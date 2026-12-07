// Every gate that needs no browser, for one baked map, in order, with one report (docs/MAP_GUIDE.md step 5): per gate
// pass, fail or a count (NOTE lines carry counts), and the first places in bake-frame coordinates (x east, z south, m). The exit code is 1
// when a judged gate fails; a gate that is not strict for this city yet prints its findings (SEEN) without failing.
// The gates are the list GATES below: adding one is one entry. Give a city name or the path of any city.json, so a
// larger or new area can be checked before it has a game page (a new map's name is its folder's parent's name).
//   npm run map:check -- <city | city.json> [--no-osm] [--only=id,id]
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isMain } from '../cli.mjs';
import { CITY_PAGE, cityMap, outDir, parseArgs, repoRoot } from './lib.mjs';
import { compareWithOsm } from './map-vs-osm.mjs';

/** A Node suite run on this map only (--city, --map): its PASS / FAIL / SEEN lines. */
const suite = (file, { shim = false } = {}) => ({ name, file: map }) => {
  const r = spawnSync(process.execPath, [...(shim ? ['--import', './test/helpers/dom-shim.mjs'] : []), `test/${file}`, `--city=${name}`, `--map=${map}`], { cwd: repoRoot, encoding: 'utf8' });
  const lines = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /^(PASS|FAIL|SEEN) /.test(l));
  if (r.status && !lines.some((l) => l.startsWith('FAIL'))) lines.push(`FAIL  ${file} exited ${r.status}: ${(r.stderr || '').trim().split('\n').slice(-1)[0]}`);
  return lines;
};
const count = (label, list, show) => [`${list.length ? 'SEEN' : 'PASS'}  ${label} ${String(list.length).padStart(4)}  ${list.slice(0, 4).map(show).join('; ')}`];
const KNOWN = (c) => c in CITY_PAGE;

/**
 * The gates, in order. run(map) -> PASS / FAIL / SEEN lines; strict(city) false turns FAIL into SEEN (printed, not
 * judged); pending names a gate that is not in this branch yet.
 */
export const GATES = [
  { id: 'standard', what: 'the world standard: road widths, ramps, freeway lanes, motorway ends, car-park lanes, buildings off the paved width (test/world-standard.mjs)', run: suite('world-standard.mjs') },
  { id: 'bridges', what: 'bridges and cuttings, standard section 2 (test/world-bridges.mjs): judged in its RULE_CITIES, printed for the others', run: suite('world-bridges.mjs', { shim: true }) },
  { id: 'repeated-points', what: 'no road centre line with two points closer than 0.5 m (a deck flares to twice its width there)', pending: 'added to test/world-bridges.mjs on branch fix/atlanta-deck-ends; it runs in the bridges gate once merged' },
  { id: 'overlaps', what: 'one surface on each spot of road, standard 1.7 (tools/road-overlaps.mjs on the mesh as built): "visible" places, where two surfaces within 3 cm fight and one draws markings or wear',
    // The cities still hold the places counted below; until branch fix/road-flicker is finished a city fails only on
    // more than its count (a new overlap). When it lands, every ceiling goes to 0. A map not listed prints its count.
    ceiling: { atlanta: 2427, chicago: 2482, miami: 1228, nyc: 957 },
    build: { atlanta: ['--prepare=samples/atlanta-drive/dress.js:prepareAtlanta', '--cut'] }, // as the city's page builds its roads
    run({ name, file }) {
      const json = `${outDir('map-check')}/${name}-overlaps.json`, top = this.ceiling[name];
      const r = spawnSync(process.execPath, ['--import', './test/helpers/dom-shim.mjs', 'tools/road-overlaps.mjs', file, ...(this.build[name] || []), `--json=${json}`], { cwd: repoRoot, encoding: 'utf8' });
      if (r.status) return [`FAIL  tools/road-overlaps.mjs exited ${r.status}: ${(r.stderr || '').trim().split('\n').slice(-1)[0]}`];
      const { visible, shared, area } = Object.values(JSON.parse(fs.readFileSync(json, 'utf8')))[0], n = visible.length;
      const st = top === undefined ? (n ? 'SEEN' : 'PASS') : n > top ? 'FAIL' : 'PASS';
      return [`${st}  visible places no more than the count recorded for this map ${String(n).padStart(5)}${top === undefined ? ' (none recorded)' : ` of ${top}`}`,
        `NOTE  visible ${n} places, ${Math.round(area.visible)} m2; plain shared asphalt ${shared.length}; largest: ${visible.slice(0, 4).map((q) => `${q.area} m2 ${q.kind} at ${Math.round(q.x)},${Math.round(q.z)}`).join('; ')}`];
    } },
  { id: 'merges', what: 'freeway merges, exits and lane tapers on the synthetic freeway (test/road-merges.mjs; the same for every city)', run: suite('road-merges.mjs') },
  { id: 'roadside', what: 'the freeway kit: placed where freeways are, nothing in a carriageway, no barrier on a deck (test/roadside.mjs)', run: suite('roadside.mjs', { shim: true }), strict: (c) => ['atlanta', 'chicago', 'miami'].includes(c) },
  { id: 'real-map', what: 'our map against OpenStreetMap: real roads left out, narrowed, streets built as expressways, freeways where no road is (tools/checks/map-vs-osm.mjs; network, cached): counted, not judged', osm: true,
    run: async (m) => { const { left, squeezed, street, extra } = await compareWithOsm(m); const cut = left.filter((l) => l.kind === 'missing');
      return [...count('real roads cut or left out', cut, (l) => `${l.L} m ${l.name || l.cls} (${l.why}) at ${l.at}`), ...count('real roads built narrower than their lanes', squeezed, (q) => `${q.L} m ${q.name} at ${q.at}`), ...count('main streets built as an expressway', street, (q) => `${q.L} m ${q.name} at ${q.at}`), ...count('freeway pieces where the real map has no road', extra, (q) => `${q.L} m ${q.name || q.cls} at ${q.at}`)]; } },
];

/** Run the gates on one map; resolves { rows: [{ id, what, lines, failed }], failed }. */
export async function mapCheck(m, { osm = true, only } = {}) {
  const rows = [];
  for (const g of GATES) {
    if ((only && !only.includes(g.id)) || (g.osm && !osm)) continue;
    if (g.pending) { rows.push({ id: g.id, what: g.what, lines: [`TODO  not in this branch: ${g.pending}`], failed: 0 }); continue; }
    const strict = g.strict ? g.strict(m.name) : true;
    let lines;
    try { lines = await g.run.call(g, m); } catch (e) { lines = [`FAIL  ${e.message.split('\n')[0]}`]; }
    if (!strict) lines = lines.map((l) => l.replace(/^FAIL /, 'SEEN '));
    rows.push({ id: g.id, what: g.what, lines, failed: lines.filter((l) => l.startsWith('FAIL')).length });
  }
  return { rows, failed: rows.reduce((s, r) => s + r.failed, 0) };
}

if (isMain(import.meta.url)) {
  const a = parseArgs();
  if (!a._[0]) { console.log('usage: npm run map:check -- <city | city.json> [--no-osm] [--only=id,id]'); process.exit(1); }
  const m = cityMap(a._[0]);
  console.log(`map check: ${m.name} (${m.file})${KNOWN(m.name) ? '' : ', a map with no game page yet'}`);
  const r = await mapCheck(m, { osm: !a['no-osm'], only: a.only ? String(a.only).split(',') : null });
  for (const g of r.rows) {
    const st = g.failed ? `FAIL ${g.failed}` : g.lines.some((l) => l.startsWith('SEEN')) ? 'seen' : g.lines[0].startsWith('TODO') ? 'todo' : 'pass';
    const pass = g.lines.filter((l) => l.startsWith('PASS')).length;
    console.log(`\n[${st}] ${g.id}: ${g.what}${pass ? `\n  ${pass} check(s) passed` : ''}`);
    for (const l of g.lines.filter((x) => !x.startsWith('PASS'))) console.log(`  ${l.length > 220 ? `${l.slice(0, 217)}...` : l}`);
    g.st = st;
  }
  console.log(`\n${m.name}: ${r.failed ? `${r.failed} judged check(s) FAILED` : 'every judged gate passed'} (${r.rows.map((g) => `${g.id} ${g.st}`).join(', ')})`);
  process.exit(r.failed ? 1 : 0);
}
