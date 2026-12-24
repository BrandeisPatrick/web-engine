// A baked city's world built headless in Node as its game builds it (docs/CHECKS.md, "World load, headless"): the
// map prepared, the roads' options, the freeway kit, the verge, sidewalks, lawns and car parks, the map's edge; no
// renderer, so no textures, no streamed tiles, no traffic, no wall kit (its textures need a browser: a cutting's walls
// are the plain concrete ones), no street or building kit. --city=long-map:<km>: the long map of test/fixtures/long-map.mjs
// dressed as Atlanta (as tools/checks/long-map.mjs loads it in the browser), for what a map's length costs the load. On the CPU only: no
// GPU queue, a few seconds a city, so each step of a load change can be measured before the browser runs.
// Prints the load by MapWorld's phases, the heap after a forced GC once loaded (what the world keeps: its plan, its
// colliders, its kept arrays), a fingerprint of what it built (every mesh's geometry and instances: a change to how the
// world is built that keeps what it builds keeps the fingerprint), its collections while loading (the young ones' and
// the full ones' freed bytes: the full ones' is the garbage that lived long enough to be promoted, what makes a long
// pause later in a browser) and the heap's high-water mark, and with
//   --heap  by function: what the load allocated (garbage included), what of it was promoted (lived through the young
//           collections: what the world keeps and the old garbage) and what it keeps (live after a GC), a load each;
//   --cpu   the load's self time by function;
// a built-in (Array push, Math.hypot) by the function that called it, the top 12 or --top=N; --callers=<function name>
// also splits that function's allocations by its callers; --sectors loads as a streamed world (the colliders kept per
// sector as they are added) and does what it does at its first update (the placement's scratch let go of, the first
// focus of the colliders), walks the focus across the map and gives the
// heap before and after, the live boxes and the longest focus call (with --heap, the kept profile as played); --held lists
// the arrays the meshes hold by mesh (lib.mjs heldArrays; headless nothing is uploaded, so all of them). --runs=N loads it N times
// (the phases' and the heap's median: the first load also compiles). Numbers move with the machine: compare one
// machine's runs before and after a change, not with a browser's.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/world-load.mjs [--city=atlanta|chicago|nyc|miami|long-map:<km>] [--heap [--callers=name]] [--cpu] [--sectors] [--held] [--top=N] [--runs=N] [--json=out.json]
import fs from 'node:fs';
import { Session } from 'node:inspector/promises';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot, heldArrays } from './lib.mjs';
import { MapWorld, parseRoadsideKit } from '../../src/world/index.js';
import { prepareAtlanta, ATL_ROADS } from '../../samples/atlanta-drive/dress.js';
import { CHI_ROADS } from '../../samples/chicago-drive/dress.js';
import { longMap } from '../../test/fixtures/long-map.mjs';

const MB = 1048576;
const file = (p) => { const b = fs.readFileSync(`${repoRoot}/samples/public/${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const json = (p) => JSON.parse(fs.readFileSync(`${repoRoot}/${p}`, 'utf8'));
/** Each city's options as its game page gives them (the ones a headless build can use). */
const CITIES = {
  atlanta: { prepare: prepareAtlanta, roads: ATL_ROADS, verge: true, ground: { walk: 'atlanta', lawn: true, lots: true }, edges: () => ({ designed: json('samples/atlanta-drive/edges.json').ends }) },
  chicago: { roads: { bridgeRules: CHI_ROADS.bridgeRules, cut: CHI_ROADS.cut, bascule: CHI_ROADS.bascule, rail: CHI_ROADS.rail } },
  nyc: { roads: { bridgeRules: true } },
  miami: { roads: { bridgeRules: true } },
};

let gc = globalThis.gc;
if (!gc) { v8.setFlagsFromString('--expose-gc'); gc = vm.runInNewContext('gc'); }
const heapMB = () => { gc(); gc(); const m = process.memoryUsage(); return { MB: +(m.heapUsed / MB).toFixed(0), buffersMB: +(m.arrayBuffers / MB).toFixed(0) }; };

/** A profile node's function: name file:line; a built-in by the function that called it. */
const fnKey = (f, up) => (f.url ? `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}` : `${f.functionName || '(native)'} in ${up}`);
let TOP = 12;
let CALLERS = '';
/** By function (and with --callers=<name>, that function's allocations by the function that called it). */
function heapByFunction(profile) {
  const m = new Map(), by = new Map(), walk = (n, up) => {
    const k = fnKey(n.callFrame, up); m.set(k, (m.get(k) || 0) + n.selfSize);
    if (CALLERS && k.startsWith(`${CALLERS} `)) by.set(up, (by.get(up) || 0) + n.selfSize);
    for (const c of n.children || []) walk(c, n.callFrame.url ? k : up);
  };
  walk(profile.head, '(root)');
  const list = (M) => [...M].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, b]) => `${(b / MB).toFixed(1)} MB ${k}`);
  return { MB: +([...m.values()].reduce((a, b) => a + b, 0) / MB).toFixed(0), top: list(m), ...(CALLERS && { callers: list(by) }) };
}
function cpuByFunction(p) {
  const id = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(), key = new Map(), m = new Map();
  for (const n of p.nodes) for (const c of n.children || []) up.set(c, n.id);
  const keyOf = (n) => {
    if (!key.has(n.id)) { let u = up.get(n.id); while (u !== undefined && !id.get(u).callFrame.url) u = up.get(u); key.set(n.id, fnKey(n.callFrame, u === undefined ? '(root)' : keyOf(id.get(u)))); }
    return key.get(n.id);
  };
  for (let i = 0; i < p.samples.length; i++) { const k = keyOf(id.get(p.samples[i])); m.set(k, (m.get(k) || 0) + (p.timeDeltas[i] || 0)); }
  return { s: +([...m.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2), top: [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, us]) => `${(us / 1e6).toFixed(2)} s ${k}`) };
}

/**
 * A fingerprint of everything the world built: every mesh's name, attributes, index and instance matrices in scene order
 * (FNV-1a over their 32-bit words). A change that only moves how the world is built (not what) keeps it.
 */
function fingerprint(world) {
  let h = 0x811c9dc5, n = 0;
  const words = (a) => { const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); n += u.length; };
  const text = (s) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); };
  world.group.traverse((o) => {
    text(o.name || o.type);
    const g = o.geometry;
    if (g) { for (const k of Object.keys(g.attributes).sort()) { text(k); words(g.attributes[k].array); } if (g.index) words(g.index.array); }
    if (o.instanceMatrix) words(o.instanceMatrix.array);
  });
  return `${(h >>> 0).toString(16)} (${(n / 1e6).toFixed(1)}M words)`;
}

/**
 * The load's collections (v8.GCProfiler): how many, their time, what the young generation's freed (short-lived
 * garbage, cheap) and what the full ones freed of the old generation and the large objects (garbage that lived long
 * enough to be promoted: what makes a long pause later), and the heap's high-water mark (before a collection).
 */
function gcSummary(p) {
  const used = (h, names) => h.heapSpaceStatistics.filter((q) => names.includes(q.spaceName)).reduce((a, q) => a + q.spaceUsedSize, 0);
  const OLD = ['old_space', 'large_object_space'], s = { minor: 0, major: 0, ms: 0, youngMB: 0, oldMB: 0, peakMB: 0 };
  for (const e of p.statistics) {
    const b = e.beforeGC, a = e.afterGC, major = /MarkSweep|MarkCompact/i.test(e.gcType);
    s.ms += e.cost / 1000; s.peakMB = Math.max(s.peakMB, b.heapStatistics.usedHeapSize / MB);
    if (major) { s.major++; s.oldMB += Math.max(0, used(b, OLD) - used(a, OLD)) / MB; } else if (/Scavenge|Minor/i.test(e.gcType)) { s.minor++; s.youngMB += Math.max(0, b.heapStatistics.usedHeapSize - a.heapStatistics.usedHeapSize) / MB; }
  }
  for (const k of ['ms', 'youngMB', 'oldMB', 'peakMB']) s[k] = Math.round(s[k]);
  return s;
}

/** Load `city` once headless; with a Session, profile it (`heap`: allocated, `cpu`: time). */
async function load(city, { session, heap, cpu, kits, sectors, held }) {
  const km = /^long-map:(\d+(\.\d+)?)$/.exec(city), C = km ? CITIES.atlanta : CITIES[city];
  const make = () => { // a fresh map each time: preparing it moves its points in place
    const raw = km ? longMap({ km: +km[1] }) : json(`samples/public/${city}/map/city.json`), map = C.prepare && !km ? C.prepare(raw) : raw;
    return new MapWorld({
      scene: new THREE.Scene(), renderer: null, terrain: false, physics: true, traffic: false, streaming: false,
      data: { map, farlandUrl: false }, roads: C.roads, verge: !!C.verge, ground: C.ground,
      roadside: kits.roadside ? { kit: kits.roadside, near: true } : undefined,
      edges: C.edges && !km ? { inset: 6, ...C.edges() } : undefined, ...(km && { spawn: { at: { x: map.starts[0].x, z: map.starts[0].z } } }),
    });
  };
  const world = make();
  if (sectors) world.colliders.page(256, true); // as a streamed world: per sector as added, every sector live until the first focus
  if (heap) await session.post('HeapProfiler.startSampling', { samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  if (cpu) { await session.post('Profiler.setSamplingInterval', { interval: 500 }); await session.post('Profiler.start'); }
  const gcp = new v8.GCProfiler(); gcp.start();
  const t0 = performance.now();
  await world.load();
  const ms = performance.now() - t0, gcs = gcSummary(gcp.stop());
  const alloc = heap ? heapByFunction((await session.post('HeapProfiler.stopSampling')).profile) : null;
  const time = cpu ? cpuByFunction((await session.post('Profiler.stop')).profile) : null;
  const r = { ms, phases: world.stats.loadPhases, heap: heapMB(), gcs, colliders: world.stats.colliders, alloc, time, built: fingerprint(world) };
  if (sectors) r.sectors = played(world, r.heap.MB);
  if (held) r.held = heldArrays(world.group, TOP);
  if (heap) { // two more loads: what was promoted (lived through young collections: the old garbage and what stays), what stays
    for (const [k, major] of [['promoted', true], ['live', false]]) {
      gc(); gc();
      await session.post('HeapProfiler.startSampling', { samplingInterval: 32768, includeObjectsCollectedByMajorGC: major, includeObjectsCollectedByMinorGC: false });
      const w = make(); if (sectors) w.colliders.page(256, true);
      await w.load();
      if (sectors) played(w, 0);
      gc(); gc();
      r[k] = heapByFunction((await session.post('HeapProfiler.stopSampling')).profile);
      r.n = w.stats.colliders; // (the world held until the profile is taken)
    }
  }
  return r;
}

/**
 * What a streamed world does at its first update (MapWorld.update): the load's scratch let go of (Props
 * dropPlacement and the rest, MapWorld._dropLoadScratch), the first focus of the colliders (kept per sector as they were
 * added: streaming.sector, ColliderGrid.page), then focused along the map's two middle lines every 8 m (a car at
 * 30 m/s, four frames): the live boxes, the rebuilds, the longest focus call and the heap after GC before and after.
 */
function played(world, heapBefore) {
  world._dropLoadScratch();
  const C = world.colliders, b = world.bounds, SO = { sector: 256, radius: 320, keep: 160 }, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  let t = performance.now();
  C.focus(b.minX, cz, SO.radius, SO.keep); // the first focus: every sector was live while loading
  const firstMs = performance.now() - t;
  gc(); // (what was let go of is not the focus calls' to collect)
  let maxMs = 0, n = 0, live = 0, maxLive = 0;
  for (const [x0, z0, x1, z1] of [[b.minX, cz, b.maxX, cz], [cx, b.minZ, cx, b.maxZ]]) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    for (let d = 0; d <= L; d += 8, n++) {
      t = performance.now(); C.focus(x0 + (x1 - x0) * d / L, z0 + (z1 - z0) * d / L, SO.radius, SO.keep); maxMs = Math.max(maxMs, performance.now() - t);
      live += C.boxes.length; maxLive = Math.max(maxLive, C.boxes.length);
    }
  }
  return { ...SO, firstMs: Math.round(firstMs), maxMs: +maxMs.toFixed(1), live: Math.round(live / n), maxLive, rebuilds: C.paged.rebuilds, sectorCount: C.paged.sectors.size, heapBefore, heapAfter: heapMB().MB };
}

export async function measure({ cities = ['atlanta'], heap = false, cpu = false, runs = 1, sectors = false, held = false } = {}) {
  const session = heap || cpu ? new Session() : null;
  if (session) { session.connect(); await session.post('HeapProfiler.enable'); await session.post('Profiler.enable'); }
  const kits = { roadside: await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') }) };
  const out = [];
  for (const city of cities) {
    const R = [];
    for (let i = 0; i < runs; i++) { R.push(await load(city, { session, heap: heap && i === runs - 1, cpu: cpu && i === runs - 1, kits, sectors: sectors && i === runs - 1, held })); gc(); }
    const med = (f) => { const v = R.map(f).sort((a, b) => a - b); return v[(v.length - 1) >> 1]; };
    const phases = Object.fromEntries(Object.keys(R[0].phases).map((k) => [k, med((r) => r.phases[k] || 0)]));
    const last = R[R.length - 1];
    out.push({ city, runs, ms: Math.round(med((r) => r.ms)), phases, heapMB: med((r) => r.heap.MB), buffersMB: med((r) => r.heap.buffersMB), gcs: last.gcs, colliders: last.colliders, built: last.built, sectors: last.sectors, held: last.held, alloc: last.alloc, time: last.time, promoted: last.promoted, live: last.live });
  }
  if (session) session.disconnect();
  return out;
}

export function report(rows) {
  return rows.map((r) => `${r.city} (headless, median of ${r.runs}): load ${(r.ms / 1000).toFixed(2)} s (${Object.entries(r.phases).filter(([, v]) => v >= 20).map(([k, v]) => `${k} ${(v / 1000).toFixed(2)}`).join(', ')}), `
    + `heap after GC ${r.heapMB} MB (buffers ${r.buffersMB}), ${r.colliders} colliders, built ${r.built}`
    + `\n  collections while loading: ${r.gcs.minor} young (freed ${r.gcs.youngMB} MB), ${r.gcs.major} full (freed ${r.gcs.oldMB} MB of old and large objects), ${r.gcs.ms} ms; heap high-water ${r.gcs.peakMB} MB`
    + (r.sectors ? `\n  as played: placement scratch let go of, colliders kept per ${r.sectors.sector} m sector (${r.sectors.sectorCount} sectors; the first focus ${r.sectors.firstMs} ms), focused along the middle lines every 8 m (radius ${r.sectors.radius}, keep ${r.sectors.keep}): `
      + `live ${r.sectors.live} boxes (at most ${r.sectors.maxLive}), ${r.sectors.rebuilds} rebuilds, the longest focus ${r.sectors.maxMs} ms; heap after GC ${r.sectors.heapBefore} MB, as played ${r.sectors.heapAfter} MB` : '')
    + (r.held ? `\n  arrays the meshes hold (no renderer: all of them), by mesh:\n    ${r.held.map(([k, b, n]) => `${(b / MB).toFixed(1)} MB ${k} (${n})`).join('\n    ')}` : '')
    + (r.time ? `\n  the load's CPU time (profiled) ${r.time.s} s:\n    ${r.time.top.join('\n    ')}` : '')
    + (r.alloc ? `\n  the load allocated ${r.alloc.MB} MB:\n    ${r.alloc.top.join('\n    ')}` : '')
    + (r.alloc && r.alloc.callers ? `\n  of which ${CALLERS}, by its caller:\n    ${r.alloc.callers.join('\n    ')}` : '')
    + (r.promoted ? `\n  promoted (lived through the young collections: what stays and the old garbage) ${r.promoted.MB} MB:\n    ${r.promoted.top.join('\n    ')}` : '')
    + (r.live ? `\n  kept (live after GC) ${r.live.MB} MB:\n    ${r.live.top.join('\n    ')}` : '')).join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs();
  for (const k of ['info', 'warn']) console[k] = () => {};
  if (a.top) TOP = +a.top;
  if (a.callers) CALLERS = String(a.callers);
  const rows = await measure({ cities: a.city ? String(a.city).split(',') : ['atlanta'], heap: !!a.heap, cpu: !!a.cpu, runs: +a.runs || 1, sectors: !!a.sectors, held: !!a.held });
  if (a.json) fs.writeFileSync(a.json, JSON.stringify(rows, null, 1));
  console.log(report(rows));
  process.exit(0);
}
