// The map as an index plus region files (tools/split-map.mjs, world/MapRegions.js) on the four baked cities: split
// then every region assembled gives back the city.json, deep-equal; any load order gives the same; a region dropped
// and loaded again gives the same; a region loaded alone holds every point and road vertex in its square; a region is
// fetched once however often it is asked for, and one dropped while it loads stays out; the far boxes come back as
// FarBuildings builds them; Atlanta's index under 15 % of its city.json; and the CLI's files (in a temp folder) load.
// Run: node test/map-regions.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { splitMap } from '../tools/split-map.mjs';
import { MapRegions } from '../src/world/MapRegions.js';
import { FarBuildings } from '../src/world/FarBuildings.js';
import { BuildingBuilder } from '../src/world/Buildings.js';
import { mulberry32 } from '../src/world/geom.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const deepEqual = (a, b) => { try { assert.deepStrictEqual(a, b); return ''; } catch (e) { return e.message.split('\n').slice(0, 6).join(' '); } };
const shuffle = (a, seed) => { const r = mulberry32(seed), o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

for (const city of ['atlanta', 'chicago', 'miami', 'nyc']) {
  const file = path.join(ROOT, `samples/public/${city}/map/city.json`), text = fs.readFileSync(file, 'utf8');
  const { index, regions } = splitMap(JSON.parse(text));
  let fetches = 0;
  const load = (url) => { fetches++; return new Promise((done) => setTimeout(() => done(JSON.parse(regions.get(path.basename(url, '.json')))), 0)); };
  const open = () => new MapRegions(index, { url: 'map/index.json', load });
  const keys = [...regions.keys()];

  // every region, in order: the city.json
  const all = open();
  await Promise.all(keys.map((k) => all.get(k)));
  const full = all.assemble(), d = deepEqual(full, JSON.parse(text));
  check(`${city}: split then every region assembled is the city.json, deep-equal (${keys.length} regions)`, !d, d);
  const want = JSON.stringify(full);

  // any order, and any order of a part of them
  const orders = [1, 2, 3].map((s) => shuffle(keys, s));
  let same = true;
  for (const o of orders) { const m = open(); for (const k of o) await m.get(k); same = same && JSON.stringify(m.assemble()) === want; }
  const part = shuffle(keys, 9).slice(0, Math.ceil(keys.length / 2)), a = open(), b = open();
  for (const k of part) await a.get(k);
  for (const k of part.slice().reverse()) await b.get(k);
  check(`${city}: three load orders give the same; half the regions in two orders give the same`, same && JSON.stringify(a.assemble()) === JSON.stringify(b.assemble()));

  // dropped and loaded again; dropped by distance
  const k0 = keys.reduce((a, k) => (index.regions[k].b > index.regions[a].b ? k : a)), r0 = all.loaded.get(k0); // the largest
  all.drop(k0);
  const without = JSON.stringify(all.assemble()), c = open();
  for (const k of keys) if (k !== k0) await c.get(k);
  await all.get(k0);
  const dropped = all.keepNear(0, 0, 0), kept = [...all.loaded.keys()];
  const e = open();
  for (const k of kept) await e.get(k);
  check(`${city}: a region dropped is as if never loaded, loaded again gives the same; keepNear(0, 0, 0) keeps ${kept.length}`,
    without === JSON.stringify(c.assemble()) && JSON.stringify(open().assemble()) !== want && dropped.length === keys.length - kept.length && JSON.stringify(all.assemble()) === JSON.stringify(e.assemble()));

  // a region alone holds every point and every road vertex in its square
  const [i, j] = k0.split('_').map(Number), S = index.region, src = JSON.parse(text), one = open();
  await one.get(k0);
  const ids = {}, got = one.assemble(ids), inSq = (p) => p[0] >= i * S && p[0] < (i + 1) * S && p[1] >= j * S && p[1] < (j + 1) * S;
  let missing = 0;
  for (const L of ['trees', 'signals', 'lamps', 'pois']) { const have = new Set((got[L] || []).map((p) => JSON.stringify(p))); for (const p of src[L] || []) if (inSq(p) && !have.has(JSON.stringify(p))) missing++; }
  const roads = new Set(got.roads.map((r) => JSON.stringify(r)));
  for (const r of src.roads) if (r.p.some(inSq) && !roads.has(JSON.stringify(r))) missing++;
  for (const L of Object.keys(ids)) got[L].forEach((it, q) => { if (JSON.stringify(it) !== JSON.stringify(src[L][ids[L][q]])) missing++; });
  check(`${city}: region ${k0} loaded alone holds every point and road vertex in its square, each under its id (${Object.values(r0.ids).reduce((s, v) => s + v.length, 0)} features)`, missing === 0, `${missing} missing`);

  // fetched once; a drop while it loads keeps it out
  fetches = 0;
  const f = open(), [x, z] = [(i + 0.5) * S, (j + 0.5) * S];
  const [n1, n2] = await Promise.all([f.need(x, z, 1500), f.need(x, z, 1500)]), once = fetches === n1.length;
  f.drop(k0);
  const p = f.get(k0);
  f.drop(k0); await p;
  check(`${city}: need(x, z, 1.5 km) twice at once fetches each region once (${n1.length}); one dropped in flight stays out`,
    once && n1.length === n2.length && n1.join() === f.near(x, z, 1500).join() && fetches === n1.length + 1 && !f.loaded.has(k0) && f.loaded.size === n1.length - 1);
}

// the far boxes, as FarBuildings builds them from the game's footprint
{
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'samples/public/atlanta/map/city.json'), 'utf8'));
  const far = new MapRegions(splitMap(src).index, { load: () => null }).far(), fb = new FarBuildings();
  src.buildings.forEach((b, id) => fb.add(id, BuildingBuilder.prototype.footprint.call({}, b), null));
  const byId = new Map(fb.items.map((it) => [it.id, it]));
  let worst = 0, turn = 0;
  for (let k = 0; k < far.n; k++) {
    const it = byId.get(far.id[k]), dy = Math.abs(((far.yaw[k] - it.yaw) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2);
    worst = Math.max(worst, Math.abs(far.x[k] - it.cx), Math.abs(far.z[k] - it.cz), Math.abs(far.w[k] - it.w), Math.abs(far.h[k] - it.h)); turn = Math.max(turn, dy);
  }
  check('far boxes: one per building FarBuildings boxes, within 0.5 m and 0.005 rad (a half turn the same box)',
    far.n === fb.items.length && new Set(far.id).size === far.n && worst <= 0.5 + 1e-3 && turn <= 0.005 + 1e-6, `${far.n} boxes, ${worst.toFixed(2)} m, ${turn.toFixed(4)} rad`);
}

// the CLI's files in a temp folder, loaded from disk; the index's size
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-regions-')), file = path.join(ROOT, 'samples/public/atlanta/map/city.json');
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'tools/split-map.mjs'), '--map', file, '--out', dir], { stdio: 'pipe' });
    const map = await MapRegions.open(path.join(dir, 'index.json'), (u) => JSON.parse(fs.readFileSync(u, 'utf8')));
    await map.need(0, 0, 20000);
    const d = deepEqual(map.assemble(), JSON.parse(fs.readFileSync(file, 'utf8')));
    const ib = fs.statSync(path.join(dir, 'index.json')).size, cb = fs.statSync(file).size;
    check('atlanta: the CLI\'s index and region files, read from disk, assemble to the city.json', !d && map.loaded.size === fs.readdirSync(path.join(dir, 'regions')).length, d);
    check('atlanta: its index under 15 % of its city.json', ib < 0.15 * cb, `${(ib / 1024).toFixed(0)} of ${(cb / 1024).toFixed(0)} KB, ${(100 * ib / cb).toFixed(1)} %`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall map-regions checks passed');
process.exit(failures ? 1 : 0);
