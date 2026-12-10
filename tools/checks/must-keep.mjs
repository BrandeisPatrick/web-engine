// A city's must-keep list judged on its baked map: what the design must not lose while it simplifies, merges or drops
// (docs/WORLD_STANDARD.md rule 0). The list is samples/<page>/must-keep.json (format: docs/bigmaps/inspector.md):
//   roads        a named road is in the map: its class, near each of its places (`at`, within `within` m, 15), a deck
//                there or not (`deck`), crossing a road of another name there with no junction (`crosses`: over or
//                under it, a deck or a cutting), one-way toward a compass point there (`oneway`: n, s, e or w)
//   connections  a car drives from one place to another on the road graph: directed, on the classes traffic drives (no
//                service roads, no paths), through the `via` places in order, only on `classes` / `names` when given,
//                no longer than `max` m; `both`: the way back too
//   places       a `building` of at least `height` m within `within` m (40), a `park` or `water` at the point, `open`
//                ground (no building within `radius` m), a `start` of that name, `charted` land
// Places are [x, z] in the bake frame (x east, z south, m). A connection's end is a place, a road's name, or
// { road, at, within }. A name matches the map's name alone or with more words after it ("10th Street" matches
// "10th Street Northeast", not "West 10th Street"). An item marked `planned` (true or the reason) is judged and
// printed (SEEN), not failed: a design target the map does not have yet. Prints a line per item with the reason and exits 1 on a failure;
// --json writes the failures as issues for the inspector (samples/dev/map-inspect.html?issues=). The inspector judges
// the list with this same module, so nothing from Node is imported at the top.
//   node tools/checks/must-keep.mjs <city | city.json> [--list=must-keep.json] [--json=issues.json]
import { MinHeap } from '../../src/physics/spatial.js';
import { centroid, pointInPoly } from '../../src/world/geom.js';

/** The classes traffic drives (TrafficSim's), with their ramps. */
export const DRIVE = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/;
const COMPASS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const WITHIN = 15;
export const named = (n, name) => !!n && (n === name || n.startsWith(`${name} `));
const fmt = (p) => `(${Math.round(p[0])}, ${Math.round(p[1])})`;
const list = (v) => (v == null ? null : [].concat(v));
const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const crossing = (a, b, c, d) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);

/** Distance from p to the segment a-b, and the share of the way along it of the nearest point. */
export function toSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return [Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]), t];
}

/** The road graph: a node per distinct point of the drivable roads, a segment { r, a, b, L } per pair, out[node]: the segments a car leaves it by. */
export function roadGraph(map) {
  const id = new Map(), xy = [], out = [], segs = [];
  const node = (p) => { const k = `${p[0]},${p[1]}`; let i = id.get(k); if (i === undefined) { id.set(k, (i = xy.length)); xy.push(p); out.push([]); } return i; };
  for (const r of map.roads) {
    if (!DRIVE.test(r.c) || !r.p || r.p.length < 2) continue;
    for (let i = 1; i < r.p.length; i++) {
      const s = { r, a: node(r.p[i - 1]), b: node(r.p[i]), L: Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]) };
      segs.push(s); out[s.a].push(s); if (!r.o) out[s.b].push(s);
    }
  }
  return { xy, out, segs };
}

/**
 * A connection's end as seeds: [{ node, cost }] a car leaves from (from) or arrives by (to), with the part of the
 * segment between the node and the place; `on` the segments at the place. Null with a reason when none is near.
 */
function seeds(G, end, pass, arrive) {
  const e = typeof end === 'string' ? { road: end } : Array.isArray(end) ? { at: end } : end;
  const fits = (s) => (e.road ? named(s.r.n, e.road) : pass(s));
  if (!e.at) {
    const n = new Set();
    for (const s of G.segs) if (fits(s)) { n.add(s.a); n.add(s.b); }
    return n.size ? { list: [...n].map((node) => ({ node, cost: 0 })), on: [], label: e.road } : { why: `no drivable road named ${e.road}` };
  }
  const W = e.within ?? WITHIN, out = [], on = [];
  for (const s of G.segs) {
    if (!fits(s)) continue;
    const [d, t] = toSegment(e.at, G.xy[s.a], G.xy[s.b]);
    if (d > W) continue;
    on.push({ s, t });
    // leaving: forward to b, back to a on a two-way road; arriving: from a, or from b on a two-way road
    if (arrive) { out.push({ node: s.a, cost: t * s.L }); if (!s.r.o) out.push({ node: s.b, cost: (1 - t) * s.L }); }
    else { out.push({ node: s.b, cost: (1 - t) * s.L }); if (!s.r.o) out.push({ node: s.a, cost: t * s.L }); }
  }
  const label = `${e.road ? `${e.road} at ` : ''}${fmt(e.at)}`;
  return out.length ? { list: out, on, label, at: e.at } : { why: `no ${e.road ? `road named ${e.road}` : 'drivable road the route may use'} within ${W} m of ${fmt(e.at)}` };
}

/** The shortest drive from one end to the other: { L, path } or { why }. */
function drive(G, from, to, pass) {
  const A = seeds(G, from, pass, false), B = seeds(G, to, pass, true);
  if (A.why || B.why) return { why: A.why || B.why, at: A.at || B.at };
  const n = G.xy.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = new MinHeap();
  for (const { node, cost } of A.list) if (cost < dist[node]) { dist[node] = cost; prev[node] = -1; heap.push(cost, node); }
  while (heap.size) {
    const u = heap.pop();
    if (heap.lastKey > dist[u]) continue;
    for (const s of G.out[u]) {
      if (!pass(s)) continue;
      const v = s.a === u ? s.b : s.a, d = dist[u] + s.L;
      if (d < dist[v]) { dist[v] = d; prev[v] = u; heap.push(d, v); }
    }
  }
  let L = Infinity, last = -1;
  for (const { node, cost } of B.list) if (dist[node] + cost < L) { L = dist[node] + cost; last = node; }
  for (const a of A.on) for (const b of B.on) { // both places on one segment, the second ahead (or either way on a two-way road)
    const d = (b.t - a.t) * a.s.L;
    if (a.s === b.s && (d >= 0 || !a.s.r.o) && Math.abs(d) < L) { L = Math.abs(d); last = -2; }
  }
  if (L === Infinity) return { why: `no drive from ${A.label} to ${B.label}` };
  const path = [];
  for (let v = last; v >= 0; v = prev[v]) path.push(G.xy[v]);
  path.reverse();
  if (A.at) path.unshift(A.at);
  if (B.at) path.push(B.at);
  return { L, path };
}

const where = (e) => (typeof e === 'string' ? null : Array.isArray(e) ? e : e.at || null);

function connection(G, c) {
  const cls = list(c.classes), names = list(c.names);
  const pass = (s) => (!cls || cls.includes(s.r.c)) && (!names || names.some((m) => named(s.r.n, m)));
  const stops = [c.from, ...(c.via || []), c.to], lines = [], parts = [];
  for (const way of c.both ? [stops, [...stops].reverse()] : [stops]) {
    let L = 0;
    for (let i = 1; i < way.length; i++) {
      const d = drive(G, way[i - 1], way[i], pass);
      if (d.why) return { ok: false, why: `${c.both && parts.length ? 'back: ' : ''}${d.why}`, lines };
      L += d.L; lines.push(d.path);
    }
    if (c.max && L > c.max) return { ok: false, why: `${Math.round(L)} m, over its ${c.max} m`, lines };
    parts.push(`${Math.round(L)} m`);
  }
  return { ok: true, why: `${parts.join(' there, ')}${c.both ? ' back' : ''}${cls ? ` on ${cls.join(', ')}` : ''}${names ? ` along ${names.join(', ')}` : ''}${c.max ? ` (at most ${c.max} m)` : ''}`, lines };
}

function road(map, it) {
  const cls = list(it.class), W = it.within ?? WITHIN;
  const all = map.roads.filter((r) => named(r.n, it.name) && r.p && r.p.length > 1), pieces = all.filter((r) => !cls || cls.includes(r.c));
  if (!pieces.length) return { ok: false, why: all.length ? `${it.name} is there as ${[...new Set(all.map((r) => r.c))].join(', ')}, not ${cls.join(', ')}` : `no road named ${it.name}`, lines: all.map((r) => r.p) };
  const lines = pieces.map((r) => r.p), notes = [];
  const near = (p) => {
    const hits = [];
    for (const r of pieces) for (let i = 1; i < r.p.length; i++) { const [d] = toSegment(p, r.p[i - 1], r.p[i]); if (d <= W) hits.push({ r, i, d }); }
    return hits;
  };
  for (const p of it.at || []) {
    const hits = near(p);
    if (!hits.length) {
      let best = Infinity;
      for (const r of pieces) for (let i = 1; i < r.p.length; i++) best = Math.min(best, toSegment(p, r.p[i - 1], r.p[i])[0]);
      return { ok: false, why: `not within ${W} m of ${fmt(p)} (nearest ${Math.round(best)} m)`, lines };
    }
    if (it.deck !== undefined && hits.some((h) => !!h.r.b) !== it.deck) return { ok: false, why: it.deck ? `no deck at ${fmt(p)}` : `a deck at ${fmt(p)}`, lines };
    if (it.crosses) {
      const other = map.roads.filter((r) => named(r.n, it.crosses)), ends = new Set(other.flatMap((r) => r.p.map(String)));
      if (!hits.some(({ r, i }) => other.some((o) => o.p.some((q, j) => j && crossing(r.p[i - 1], r.p[i], o.p[j - 1], q))))) return { ok: false, why: `does not cross ${it.crosses} at ${fmt(p)}`, lines };
      if (hits.some(({ r }) => r.p.some((q) => ends.has(String(q))))) return { ok: false, why: `meets ${it.crosses} at a junction at ${fmt(p)}`, lines };
    }
    if (it.oneway) {
      const [cx, cz] = COMPASS[it.oneway];
      const bad = hits.find(({ r, i }) => { const dx = r.p[i][0] - r.p[i - 1][0], dz = r.p[i][1] - r.p[i - 1][1]; return !r.o || (dx * cx + dz * cz) / (Math.hypot(dx, dz) || 1) < 0.5; });
      if (bad) return { ok: false, why: bad.r.o ? `one-way the other way at ${fmt(p)}` : `two-way at ${fmt(p)}`, lines };
    }
  }
  if (it.deck !== undefined) notes.push(it.deck ? 'a deck there' : 'no deck there');
  if (it.crosses) notes.push(`crossing ${it.crosses} with no junction`);
  if (it.oneway) notes.push(`one-way ${it.oneway}`);
  return { ok: true, why: `${pieces.length} piece(s) of ${[...new Set(pieces.map((r) => r.c))].join(', ')}${it.at ? `, within ${W} m of ${it.at.length} place(s)` : ''}${notes.length ? `, ${notes.join(', ')}` : ''}`, lines };
}

function place(map, it) {
  const [x, z] = it.at || [0, 0], inside = (list) => (list || []).some((a) => pointInPoly(x, z, a.p, a.hl));
  if (it.kind === 'building') {
    const W = it.within ?? 40;
    let top = 0;
    for (const b of map.buildings) {
      const c = centroid(b.p);
      if ((b.h || 0) > top && (Math.hypot(c[0] - x, c[1] - z) <= W || pointInPoly(x, z, b.p, b.hl))) top = b.h;
    }
    return { ok: top >= it.height, why: top ? `the tallest within ${W} m is ${Math.round(top)} m (at least ${it.height})` : `no building within ${W} m` };
  }
  if (it.kind === 'park' || it.kind === 'water') return { ok: inside(it.kind === 'park' ? map.parks : map.water), why: `${inside(it.kind === 'park' ? map.parks : map.water) ? '' : 'no '}${it.kind} at ${fmt(it.at)}` };
  if (it.kind === 'open') {
    const n = map.buildings.filter((b) => pointInPoly(x, z, b.p, b.hl) || b.p.some((q) => Math.hypot(q[0] - x, q[1] - z) < it.radius)).length;
    return { ok: !n, why: `${n || 'no'} building(s) within ${it.radius} m` };
  }
  if (it.kind === 'start') {
    const s = (map.starts || []).find((q) => q.name === it.name);
    return s ? { ok: true, why: `at ${fmt(s.p)}`, at: [s.p] } : { ok: false, why: `no start named ${it.name}` };
  }
  if (it.kind === 'charted') {
    const B = map.bounds, rings = map.charted || [[[B.minX, B.minZ], [B.maxX, B.minZ], [B.maxX, B.maxZ], [B.minX, B.maxZ]]];
    const ok = rings.some((r) => pointInPoly(x, z, r));
    return { ok, why: ok ? 'inside the outline' : 'outside the outline' };
  }
  return { ok: false, why: `unknown kind ${it.kind}` };
}

/**
 * Judge a must-keep list on a map: [{ id, type: 'road' | 'connection' | 'place', says, ok, planned, why, at: [[x, z]]
 * (the item's places), lines: [[[x, z], ...]] (the road's pieces, the drive found) }].
 */
export function mustKeep(map, mk) {
  const G = roadGraph(map), out = [];
  for (const it of mk.roads || []) out.push({ type: 'road', ...it, ...road(map, it), at: it.at || [] });
  for (const it of mk.connections || []) out.push({ type: 'connection', ...it, ...connection(G, it), at: [it.from, ...(it.via || []), it.to].map(where).filter(Boolean) });
  for (const it of mk.places || []) { const r = place(map, it); out.push({ type: 'place', ...it, ...r, at: r.at || (it.at ? [it.at] : []), lines: [] }); }
  return out;
}

/** The report's line for one item. */
export const itemLine = (r) => `${r.ok ? 'PASS' : r.planned ? 'SEEN' : 'FAIL'}  ${r.id.padEnd(4)} ${r.type.padEnd(10)} ${r.says ? `${r.says}: ` : ''}${r.why}${
  !r.planned ? '' : r.ok ? ' (marked planned, and there now: drop the mark)' : typeof r.planned === 'string' ? ` (planned: ${r.planned})` : ' (planned)'}`;

if (/tools[\\/]checks[\\/]must-keep\.mjs$/.test(globalThis.process?.argv?.[1] || '')) {
  const LIB = './lib.mjs', FS = 'node:fs', PATH = 'node:path'; // not resolved by the inspector's bundler
  const [{ CITY_PAGE, cityMap, parseArgs, repoRoot }, fs, path] = await Promise.all([import(/* @vite-ignore */ LIB), import(/* @vite-ignore */ FS), import(/* @vite-ignore */ PATH)]);
  const a = parseArgs();
  if (!a._[0]) { console.log('usage: node tools/checks/must-keep.mjs <city | city.json> [--list=must-keep.json] [--json=issues.json]'); process.exit(1); }
  const m = cityMap(a._[0]), file = a.list || path.join(repoRoot, 'samples', CITY_PAGE[m.name] || `${m.name}-drive`, 'must-keep.json');
  if (!fs.existsSync(file)) { console.log(`no must-keep list at ${file}`); process.exit(1); }
  const rows = mustKeep(m.data, JSON.parse(fs.readFileSync(file, 'utf8')));
  console.log(`must-keep: ${m.name} (${m.file}) against ${path.relative(repoRoot, file)}`);
  for (const r of rows) console.log(itemLine(r));
  const bad = rows.filter((r) => !r.ok && !r.planned), seen = rows.filter((r) => !r.ok && r.planned);
  console.log(`\n${m.name}: ${rows.length - bad.length - seen.length} of ${rows.length} items kept${seen.length ? `, ${seen.length} planned not there yet (${seen.map((r) => r.id).join(', ')})` : ''}${bad.length ? `, ${bad.length} FAILED (${bad.map((r) => r.id).join(', ')})` : ''}`);
  if (a.json) {
    fs.writeFileSync(a.json, JSON.stringify({ about: `must-keep failures on ${m.name}`, issues: rows.filter((r) => !r.ok).map((r) => ({ at: r.at[0] || null, t: `${r.id} ${r.why}` })) }));
    console.log(`issues: ${a.json}`);
  }
  process.exit(bad.length ? 1 : 0);
}
