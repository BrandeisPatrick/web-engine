// What a map's area costs the engine, headless (docs/bigmaps/scale.md): the synthetic metro map of
// test/fixtures/metro-map.mjs (Atlanta's densities) dressed as Atlanta (its prepare: street trees and freeway woods;
// its roads, verge, ground, freeway kit, and an edge round the outline), built in Node as tools/checks/world-load.mjs
// builds a city, one size at a time, each in its own process (V8's heap capped at 3 GB; `--runner`: a command each is
// started through, such as tools/team/cpu-run.sh). A metro size whose peak memory, on a straight line through the
// metro sizes before it, would pass --max-gb (default 2.5) or what the machine has free less 1 GB is not loaded, nor
// is a larger one; a run is stopped at 1.4 times that. With two metro sizes loaded, one not loaded is estimated on a
// straight line through them (the fixture's own counts are exact) and marked so. Atlanta is the first row, built with
// its own options as world-load.mjs builds it; then world-load's own measure() reads it in the same process (the two
// must read alike). world-load.mjs is imported, not changed: its measure() builds only a named city or the long map,
// so the load is copied here.
// Per size: the load by MapWorld's phases, the heap after a forced GC as loaded and as played (world-load --sectors:
// the load's scratch let go of, the colliders paged per sector, the road surface's tiles past a browser's road reach
// of the spawn let go of), the buffers, the process's peak memory, the colliders;
// then what each structure holds, walked from the world in the order below (an object reached from an earlier one
// counts there): its JS objects (estimated at V8's sizes), the typed arrays it keeps, and the vertex arrays a browser
// drops once they are uploaded (render/Memory.js, MapWorld.trimMemory); each per km2 of charted area. The lane graph
// (TrafficSim), the buildings' footprints and the far city (FarBuildings) are built for the count, as a browser's
// load builds them (headless builds every building instead of streaming tiles). The estimate for a browser tier:
// each structure's JS and kept arrays, less what a browser does not keep (the road build buffers, the full building
// build), per km2, scaled by Atlanta's browser readings (bench/map-costs.json "heap").
//   node --import ./test/helpers/dom-shim.mjs tools/checks/map-scale.mjs [--rows=atlanta,metro:5,metro:10,metro:15,metro:50,metro:150]
//     [--backdrop=0] [--seed=1] [--max-gb=2.5] [--runner=tools/team/cpu-run.sh] [--json=out.json]
//   a row: atlanta, metro:<km2> or long-map:<km>; --json keeps every number, --from=out.json prints a kept run again
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import v8 from 'node:v8';
import vm from 'node:vm';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot } from './lib.mjs';
import { measure } from './world-load.mjs';
import { formatTable } from '../../test/browser/playwright.config.mjs';
import { MapWorld, parseRoadsideKit, BuildingBuilder, FarBuildings, TrafficSim, buildSignalInfos } from '../../src/world/index.js';
import { roadReach } from '../../src/world/MapWorld.js';
import { TileStreamer } from '../../src/world/TileStreamer.js';
import { signedArea } from '../../src/world/geom.js';
import { prepareAtlanta, ATL_ROADS } from '../../samples/atlanta-drive/dress.js';
import { metroMap } from '../../test/fixtures/metro-map.mjs';
import { longMap } from '../../test/fixtures/long-map.mjs';

const MB = 1048576;
const ROAD_REACH = roadReach({ far: 3200, fov: 62, aspect: 16 / 9 }); // m: a browser's road tiles round the camera (Atlanta's, the metro and long maps')
const COSTS = JSON.parse(fs.readFileSync(`${repoRoot}bench/map-costs.json`, 'utf8'));
const json = (p) => JSON.parse(fs.readFileSync(`${repoRoot}${p}`, 'utf8'));
const file = (p) => { const b = fs.readFileSync(`${repoRoot}samples/public/${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
let gc = globalThis.gc;
if (!gc) { v8.setFlagsFromString('--expose-gc'); gc = vm.runInNewContext('gc'); }
const heap = () => { gc(); gc(); const m = process.memoryUsage(); return { MB: m.heapUsed / MB, buffersMB: m.arrayBuffers / MB }; };

/**
 * The structures, in the order they are walked (what one reaches that an earlier one did not is its own). scope:
 * global (kept for the whole map today, and by the sector plan: ENGINE.md "Sectors"), sector (built per sector in the
 * plan), tiles (streamed in a browser), perimeter (grows with the outline), load (let go of in a browser).
 */
const STRUCTURES = [
  ['map data', 'global', (w) => [w.data]],
  ['raster', 'global', (w) => [w.raster]],
  ['terrain surface, cutting', 'global', (w) => [w.surface, w.terrain]],
  ['road build buffers', 'load', (w) => (w.net ? [w.net.solid, w.net.walk, w.net.railBuf, w.net.tactile] : [])],
  ['road plan', 'global', (w) => [w.net, w.deckHash, w.raised]],
  ['lane graph', 'global', (w, x) => [x.lanes]],
  ['colliders (paged)', 'global', (w) => [w.colliders, w.physics]],
  ['building footprints', 'global', (w, x) => [x.footprints]],
  ['far city', 'global', (w, x) => [x.far]],
  ['props, trees', 'sector', (w) => [w.props, w.lots]],
  ['verge', 'sector', (w) => [w.verge]],
  ['freeway kit, walls', 'sector', (w) => [w.roadside, w.walls]],
  ['edge', 'perimeter', (w) => [w.edges]],
  ['buildings (full build)', 'tiles', (w) => w.group.children.filter((o) => /^buildings/.test(o.name))],
  ['road, ground meshes', 'sector', (w) => [w.group]],
  ['rest of the world', 'global', (w) => Object.values(w)],
];

/**
 * A walker: what is reachable from a root that no earlier walk reached. JS objects at V8's 64-bit sizes (no pointer
 * compression: an object 3 words and a word a property, an array 6 words and a word an element, a boxed number 16
 * bytes, a text once), typed arrays by their length (a view into a shared pool counts its own part): `gpu` when
 * `drop` holds them (a static mesh's vertex arrays, dropped after their upload in a browser), else `kept`. Functions
 * are not entered (a closure's captures are missed).
 */
function walker(drop, skip) {
  const seen = new WeakSet(skip), texts = new Set();
  return (roots) => {
    const o = { js: 0, kept: 0, gpu: 0, objects: 0 }, stack = [];
    const val = (e) => {
      if (e !== null && (typeof e === 'object' || typeof e === 'function')) stack.push(e);
      else if (typeof e === 'string') { if (!texts.has(e)) { texts.add(e); o.js += 24 + e.length; } } else if (typeof e === 'number' && !Number.isInteger(e)) o.js += 16;
    };
    roots.forEach(val);
    while (stack.length) {
      const v = stack.pop();
      if (v === null || v === undefined || seen.has(v)) continue;
      seen.add(v); o.objects++;
      if (typeof v === 'function') { o.js += 64; continue; }
      if (ArrayBuffer.isView(v)) { o.js += 80; o[drop.has(v) ? 'gpu' : 'kept'] += v.byteLength; continue; }
      if (v instanceof ArrayBuffer) { o.kept += v.byteLength; continue; }
      if (Array.isArray(v)) { o.js += 48 + 8 * v.length; if (!v.every((e) => typeof e === 'number')) for (const e of v) val(e); continue; }
      if (v instanceof Map) { o.js += 64 + 24 * v.size; for (const [k, e] of v) { val(k); val(e); } continue; }
      if (v instanceof Set) { o.js += 64 + 16 * v.size; for (const e of v) val(e); continue; }
      if (v instanceof WeakMap || v instanceof WeakSet || v instanceof Promise) { o.js += 32; continue; }
      const keys = Object.keys(v); o.js += 24 + 8 * keys.length;
      for (const k of keys) if (k !== 'parent') val(v[k]);
    }
    return o;
  };
}

/** The vertex arrays a browser drops once uploaded (render/Memory.js releaseStaticGeometry's rule). */
function dropped(group) {
  const s = new Set();
  group.traverse((m) => {
    if (!m.isMesh || m.isBatchedMesh || m.isSkinnedMesh || m.morphTargetInfluences || !m.geometry || m.userData.keepCpu) return;
    const g = m.geometry;
    for (const a of [...Object.values(g.attributes), g.index]) if (a && a.array && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.usage === THREE.StaticDrawUsage) s.add(a.array);
  });
  return s;
}

/** One row, in this process: build the world, read it, walk it. what: atlanta | metro:<km2> | long-map:<km>. */
async function row(what, { seed = 1, backdrop = 0 } = {}) {
  for (const k of ['info', 'warn', 'log']) console[k] = () => {};
  const r = await build(what, { seed, backdrop }), peakMB = process.resourceUsage().maxRSS / 1024;
  // world-load's own reading of Atlanta, once ours is let go of: the two loads must read alike
  const ref = what === 'atlanta' ? (await measure({ cities: ['atlanta'], sectors: true }))[0] : null;
  return { ...r, peakMB: Math.round(peakMB), ...(ref && { ref: { loaded: ref.heapMB, played: ref.sectors.heapAfter } }) };
}

async function build(what, { seed, backdrop }) {
  const [kind, size] = what.split(':'), atl = kind === 'atlanta';
  const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
  const raw = atl ? json('samples/public/atlanta/map/city.json') : kind === 'metro' ? metroMap({ km2: +size, seed, backdrop }) : longMap({ km: +size });
  const text = JSON.stringify(raw), fileMB = text.length / MB, gzMB = zlib.gzipSync(text).length / MB;
  const map = kind === 'long-map' ? raw : prepareAtlanta(raw);
  const km2 = map.charted.reduce((a, q) => a + Math.abs(signedArea(q)), 0) / 1e6, B = map.bounds;
  const start = map.starts[0], at = start.p ? { x: start.p[0], z: start.p[1] } : { x: start.x, z: start.z };
  const base = heap(), t0 = performance.now();
  const world = new MapWorld({
    scene: new THREE.Scene(), renderer: null, terrain: false, physics: true, traffic: false, streaming: false,
    data: { map, farlandUrl: false }, roads: ATL_ROADS, verge: true, ground: { walk: 'atlanta', lawn: true, lots: true },
    roadside: { kit, near: true }, edges: kind === 'long-map' ? undefined : { inset: 6, ...(atl && { designed: json('samples/atlanta-drive/edges.json').ends }) },
    ...(!atl && { spawn: { at } }),
  });
  await world.load();
  const ms = performance.now() - t0, loaded = heap();
  // the lane graph, which a browser's load builds from the road plan before its first update lets the plan go (Traffic;
  // counted with the extras below, not as played)
  const lanes = new TrafficSim({ roads: TrafficSim.roadsFrom(world.net), signals: buildSignalInfos({ props: world.props }), groundAt: (x, z, y) => world.getGroundHeight(x, z, y), spawn: world.getSpawn().position, count: 1 });
  lanes.build();
  const laneMB = heap().MB - loaded.MB;
  world._dropLoadScratch(); world.colliders.page(256); // as played (world-load.mjs --sectors)
  // the road surface's tiles a browser keeps at the spawn (the world's origin): within the road reach of its camera
  // (MapWorld roadReach); headless builds every tile at load
  for (const m of world.group.children.filter((o) => o.name === 'roads' && TileStreamer.rectDist(o.userData.tile, 0, 0) > ROAD_REACH)) { world.group.remove(m); m.geometry.dispose(); }
  const played = heap(); played.MB -= laneMB;
  // what a browser's load also builds: every building's footprint (the streamed tiles' and the far city's input) and
  // the far city's boxes
  const probe = new BuildingBuilder(world.bounds, { ...world._buildingOpts(), grid: false });
  const footprints = world.data.buildings.map((b) => { try { return b && probe.footprint(b); } catch { return null; } });
  const far = new FarBuildings();
  footprints.forEach((fp, i) => fp && far.add(i, fp, [0.5, 0.5, 0.5], `${i & 7},${(i >> 3) & 7}`));
  far.build();
  const extras = heap(), x = { lanes, footprints, far };
  const walk = walker(dropped(world.group), [world, world.scene]), structures = [];
  for (const [name, scope, roots] of STRUCTURES) structures.push({ name, scope, ...walk(roots(world, x).filter(Boolean)) });
  return {
    what, km2: +km2.toFixed(2), boxKm2: +(((B.maxX - B.minX) * (B.maxZ - B.minZ)) / 1e6).toFixed(2), buildings: map.buildings.length, roads: map.roads.length,
    fileMB: +fileMB.toFixed(2), gzMB: +gzMB.toFixed(2), ms: Math.round(ms), phases: world.stats.loadPhases, colliders: world.stats.colliders,
    heap: { base: +base.MB.toFixed(1), loaded: +loaded.MB.toFixed(1), played: +played.MB.toFixed(1), extras: +(extras.MB - played.MB).toFixed(1), buffers: +played.buffersMB.toFixed(1) },
    structures: structures.map((q) => ({ ...q, js: +(q.js / MB).toFixed(2), kept: +(q.kept / MB).toFixed(2), gpu: +(q.gpu / MB).toFixed(2) })),
  };
}

/** Free memory as macOS counts it (free, inactive and speculative pages), MB. */
function availableMB() {
  try {
    const s = execFileSync('vm_stat', { encoding: 'utf8' }), page = +(/page size of (\d+)/.exec(s) || [0, 16384])[1];
    return ['free', 'inactive', 'speculative'].reduce((a, k) => a + +(new RegExp(`Pages ${k}:\\s+(\\d+)`).exec(s) || [0, 0])[1], 0) * page / MB;
  } catch { return Infinity; }
}

/** The resident memory of a process and everything it started, MB, and their pids. */
function treeMB(pid) {
  const ps = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,rss='], { encoding: 'utf8' }).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const tree = new Set([pid]);
  for (let grew = true; grew;) { grew = false; for (const [p, pp] of ps) if (tree.has(pp) && !tree.has(p)) { tree.add(p); grew = true; } }
  return { MB: ps.reduce((a, [p, , rss]) => a + (tree.has(p) ? rss / 1024 : 0), 0), pids: [...tree] };
}

/** A straight line through points (least squares): x -> y. */
const linear = (xs, ys) => {
  const n = xs.length, mx = xs.reduce((a, x) => a + x, 0) / n, my = ys.reduce((a, y) => a + y, 0) / n, sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const b = sxx ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx : my / mx;
  return (x) => my + b * (x - mx);
};

/** A metro row not loaded: the fixture's own numbers, every reading on a straight line through the metro rows that loaded. */
function estimate(rows, what, { seed, backdrop }) {
  const km2Want = +what.split(':')[1], raw = metroMap({ km2: km2Want, seed, backdrop }), text = JSON.stringify(raw), B = raw.bounds;
  const km2 = raw.charted.reduce((a, q) => a + Math.abs(signedArea(q)), 0) / 1e6, xs = rows.map((r) => r.km2);
  const walk = (v, get) => (typeof v === 'number' ? +linear(xs, rows.map(get))(km2).toFixed(2) : Array.isArray(v) ? v.map((e, i) => walk(e, (r) => get(r)[i]))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, e]) => [k, walk(e, (r) => get(r)[k])])) : v);
  return {
    ...walk(rows[rows.length - 1], (r) => r), what, estimated: true, km2: +km2.toFixed(2), boxKm2: +(((B.maxX - B.minX) * (B.maxZ - B.minZ)) / 1e6).toFixed(2),
    buildings: raw.buildings.length, roads: raw.roads.length, fileMB: +(text.length / MB).toFixed(2), gzMB: +(zlib.gzipSync(text).length / MB).toFixed(2),
  };
}

/**
 * Each row in its own process, one at a time, its memory watched. A metro size whose peak memory, on a straight line
 * through the metro rows before it, would pass `maxGB` (or what the machine has free less 1 GB) is not loaded, nor is
 * any after one that did not load or was stopped (at 1.4 times that): with two metro rows loaded, it is estimated.
 */
export async function scale({ rows = ['atlanta', 'metro:5', 'metro:10', 'metro:15', 'metro:50', 'metro:150'], seed = 1, backdrop = 0, maxGB = 2.5, runner = '' } = {}) {
  const out = [], metro = () => out.filter((r) => r.what.startsWith('metro:') && !r.error && !r.estimated);
  let stop = '';
  for (const what of rows) {
    const free = availableMB(), cap = Math.min(maxGB * 1024, free - 1024), kill = Math.min(cap * 1.4, free - 512), km2 = what.startsWith('metro:') ? +what.split(':')[1] : 0;
    const M = metro(), peak = km2 && M.length ? (M.length > 1 ? linear(M.map((r) => r.km2), M.map((r) => r.peakMB))(km2) : (M[0].peakMB / M[0].km2) * km2) : 0;
    const why = stop ? `a smaller size was not loaded` : peak > cap ? `its peak memory would be about ${(peak / 1024).toFixed(1)} GB, past the cap of ${(cap / 1024).toFixed(1)} GB` : '';
    if (why) {
      stop = stop || why;
      out.push(km2 && M.length > 1 ? { ...estimate(M, what, { seed, backdrop }), note: `not loaded (${why}): estimated` } : { what, error: `not loaded (${why})` });
      process.stderr.write(`${what}: not loaded (${why})\n`);
      continue;
    }
    const r = await new Promise((resolve) => {
      const cmd = [process.execPath, '--max-old-space-size=3072', '--import', `${repoRoot}test/helpers/dom-shim.mjs`, new URL(import.meta.url).pathname, `--one=${what}`, `--seed=${seed}`, `--backdrop=${backdrop}`];
      const child = runner ? spawn(runner, cmd, { stdio: ['ignore', 'pipe', 'pipe'] }) : spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '', killed = '';
      const watch = setInterval(() => {
        try {
          const t = treeMB(child.pid);
          if (t.MB > kill) { killed = `stopped at ${(t.MB / 1024).toFixed(1)} GB, past ${(kill / 1024).toFixed(1)} GB`; for (const p of t.pids.reverse()) try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } }
        } catch { /* exited */ }
      }, 500);
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      child.on('close', () => {
        clearInterval(watch);
        const line = stdout.split('\n').find((l) => l.startsWith('@@row '));
        resolve(line ? JSON.parse(line.slice(6)) : { what, error: killed || `did not load: ${stderr.trim().split('\n').filter((l) => /Error|error/.test(l))[0] || stderr.trim().slice(-200)}` });
      });
    });
    if (r.error) { stop = r.error; out.push(km2 && metro().length > 1 ? { ...estimate(metro(), what, { seed, backdrop }), note: `${r.error}: estimated` } : r); } else out.push(r);
    process.stderr.write(`${what}: ${r.error || `load ${(r.ms / 1000).toFixed(1)} s, heap as played ${(r.heap.played - r.heap.base).toFixed(0)} MB, peak ${r.peakMB} MB`}\n`);
  }
  return out;
}

const f1 = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(Math.abs(v) >= 10 ? 1 : 2));
/** The tables: the load per row, the structures per km2, the browser's estimate, and the largest global structures. */
export function report(rows) {
  const R = rows.filter((r) => !r.error), col = (r) => `${r.what === 'atlanta' ? 'Atlanta' : r.what.startsWith('metro') ? 'metro' : 'long map'} ${r.km2} km2${r.estimated ? ' (est.)' : ''}`;
  const line = (name, f) => ({ number: name, ...Object.fromEntries(R.map((r) => [col(r), f(r)])) });
  const kept = (s) => s.js + s.kept, browserKept = (r) => r.structures.filter((s) => s.scope !== 'load' && s.scope !== 'tiles').reduce((a, s) => a + kept(s), 0);
  // a browser's MB per km2: the walk's (less what a browser does not keep) scaled by Atlanta's browser reading over its walk
  const atl = R.find((r) => r.what === 'atlanta'), per = (t) => (COSTS.heap[t].atlantaMB - COSTS.heap[t].fixedMB) / COSTS.atlanta.km2;
  const browser = (r, t) => (atl ? f1((browserKept(r) / r.km2) / (browserKept(atl) / atl.km2) * per(t)) : '-');
  const load = [
    line('charted km2 (box)', (r) => `${r.km2} (${r.boxKm2})`), line('buildings, roads', (r) => `${r.buildings}, ${r.roads}`), line('city.json MB (gzipped)', (r) => `${r.fileMB} (${r.gzMB})`),
    line('load s', (r) => (r.ms / 1000).toFixed(1)), ...['Terrain surface', 'Road network', 'Buildings', 'Street furniture', 'Finalising'].map((p) => line(`  ${p} s`, (r) => ((r.phases[p] || 0) / 1000).toFixed(2))),
    line('heap after GC, loaded MB', (r) => f1(r.heap.loaded - r.heap.base)), line('heap as played MB', (r) => f1(r.heap.played - r.heap.base)), line('  per km2', (r) => f1((r.heap.played - r.heap.base) / r.km2)),
    line('buffers MB', (r) => f1(r.heap.buffers)), line('peak memory MB', (r) => Math.round(r.peakMB)), line('colliders (per km2)', (r) => `${Math.round(r.colliders)} (${Math.round(r.colliders / r.km2)})`),
    line('walked JS MB (of the heap as played)', (r) => `${f1(r.structures.reduce((a, s) => a + s.js, 0) - r.structures.filter((s) => ['lane graph', 'building footprints', 'far city'].includes(s.name)).reduce((a, s) => a + s.js, 0))} (${f1(r.heap.played - r.heap.base)})`),
    line('browser estimate, desktop MB per km2', (r) => browser(r, 'desktop')), line('browser estimate, phone MB per km2', (r) => browser(r, 'phone')),
  ];
  const by = STRUCTURES.map(([name, scope]) => ({ structure: name, scope, ...Object.fromEntries(R.map((r) => { const s = r.structures.find((q) => q.name === name); return [col(r), `${f1(kept(s) / r.km2)}${s.gpu > 0.05 ? ` +${f1(s.gpu / r.km2)}` : ''}`]; })) }));
  const ref = R.find((r) => r.ref);
  const last = R.filter((r) => r.what.startsWith('metro') && !r.estimated).pop() || R[0];
  const top = last ? last.structures.filter((s) => s.scope === 'global').sort((a, b) => kept(b) - kept(a)).slice(0, 3).map((s) => `${s.name} ${f1(kept(s) / last.km2)} MB/km2`) : [];
  const failed = rows.filter((r) => r.error || r.note).map((r) => `${r.what}: ${r.error || r.note}`);
  return `The load (headless; MB are V8's heap after a forced GC less the process's before the world, as world-load.mjs reads it)\n${formatTable(load)}\n`
    + (ref ? `world-load.mjs measure() on Atlanta beside it: heap after GC ${ref.ref.loaded} MB loaded, ${ref.ref.played} MB as played (this tool: ${f1(ref.heap.loaded)} and ${f1(ref.heap.played)} with the process's own)\n` : '')
    + `\nBy structure, as played: MB per km2 of JS objects and kept arrays (+ the vertex arrays a browser drops once uploaded)\n${formatTable(by)}\n`
    + (top.length ? `\nThe largest global structures (${col(last)}): ${top.join(', ')}\n` : '') + failed.join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs();
  if (a.one) { process.stdout.write(`\n@@row ${JSON.stringify(await row(String(a.one), { seed: +a.seed || 1, backdrop: +a.backdrop || 0 }))}\n`); process.exit(0); }
  const rows = a.from ? JSON.parse(fs.readFileSync(String(a.from), 'utf8')) : await scale({ rows: a.rows ? String(a.rows).split(',') : undefined, seed: +a.seed || 1, backdrop: +a.backdrop || 0, maxGB: +a['max-gb'] || 2.5, runner: a.runner ? String(a.runner) : '' });
  if (a.json) fs.writeFileSync(a.json, JSON.stringify(rows, null, 1));
  console.log(report(rows));
}
