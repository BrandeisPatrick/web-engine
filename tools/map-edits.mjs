// A city's designed map (docs/WORLD_STANDARD.md rule 0): the edits a level designer makes to the baked map where a
// mapped piece cannot be built so that it makes sense, applied to city.json so the game, the corner map, traffic and
// every check see one map. The list is data in the city's own folder (samples/<city>/map-edits.json), each edit with
// what the map says, what the game builds and why, and its steps on the map's ways. A way is named by its class and its
// two ends rounded to the metre ("motorway_link 1150,346>1146,252"). Steps:
//   ["drop", way...]     the way is not built; a node it leaves with fewer than three way ends is no junction any more
//   ["ground", way...]   a way tagged bridge is built on the ground
//   ["bridge", n, way...] the way is a bridge on layer n (its map ends no longer pinned to the ground: the solver finds them)
//   ["extend", a, b]     bridge way a takes in ground way b, which continues it from a shared end: one deck runs on
//                        over b's length (the standard's rules solve its heights) and meets the ground at b's far end
//   ["join", a, b]       where way a crosses way b the two meet at a junction (a node in both)
//   ["end", a, b]        way a ends where it crosses way b, at a junction
//   ["lanes", n, way...] the way has n lanes (a ramp whose second lane came from a dropped one)
//   ["width", w, way...] the way is paved w m wide (its fitted width, tools/fit-roads.mjs: two carriageways the map stacks
//                        on two levels, laid side by side)
//   ["viaduct", h, way...] the bridge ways are one viaduct: held level, h m over the lowest ground under
//                        each, also where nothing passes under them
//                        (two carriageways side by side that would each come down between their own crossings)
//   ["snap", way, [x, z]] the way's nearer end moves onto the node at [x, z] (rounded to the metre) within 15 m: a gap the
//                        map left where a lower level it ran through is not baked
//   ["shape", way, [[x, z], ...]] the way runs along these points instead, each end on the vertex of another way within
//                        2 m (a junction there): a redraw where the mapped line leaves no room beside its neighbours
//   ["gap", way, [x, z], [x, z]] the way's part between its points nearest these is not built: two ways end there (a
//                        trail that meets a cutting the game builds no footbridge over)
//   ["mapped", way...]   the way keeps the line the map draws: tools/align-roads.mjs reads these and does not ease its
//                        route (rule 1.13); nothing to do here
//   ["pier", [[x, z], ...]] a deck on piles along these points (one more of the map's piers: land under a shore road the
//                        map draws past the bank, as a promenade built out over the water)
//   ["split", name, a, b, w] every building of that name (or at [x, z]: the building standing there) loses the band
//                        w m each side of the line a-b (a street built through it): the pieces left on either side
//                        stay buildings of their own, none if the band covers it
// A step whose way is not in the map is reported and skipped (an edit already applied, or a re-bake that moved it):
// run it again after a re-bake, after tools/fit-roads.mjs.
//   node tools/map-edits.mjs samples/public/atlanta/map/city.json samples/atlanta-drive/map-edits.json
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './cli.mjs';

/** The game page of each baked city. */
export const CITY_PAGE = { atlanta: 'atlanta-drive', chicago: 'chicago-drive', miami: 'miami-drive', nyc: 'nyc-night' };

/** A city's edit list (samples/<page>/map-edits.json) or none: the city's name or its city.json (public/<city>/map/). */
export function mapEdits(city) {
  const name = /\.json$/.test(city) ? path.basename(path.dirname(path.dirname(path.resolve(city)))) : city;
  const f = new URL(`../samples/${CITY_PAGE[name] || `${name}-drive`}/map-edits.json`, import.meta.url);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).edits : [];
}

const r0 = (v) => Math.round(v);
export const wayName = (r) => `${r.c} ${r0(r.p[0][0])},${r0(r.p[0][1])}>${r0(r.p.at(-1)[0])},${r0(r.p.at(-1)[1])}`;
const pk = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;

/** Where a crosses b first along a -> { i (a's segment), t, j (b's segment), u, p }, or null. */
function crossing(a, b) {
  for (let i = 0; i + 1 < a.p.length; i++) for (let j = 0; j + 1 < b.p.length; j++) {
    const [p, q] = [a.p[i], a.p[i + 1]], [c, d] = [b.p[j], b.p[j + 1]];
    const rx = q[0] - p[0], rz = q[1] - p[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((c[0] - p[0]) * sz - (c[1] - p[1]) * sx) / den, u = ((c[0] - p[0]) * rz - (c[1] - p[1]) * rx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { i, t, j, u, p: [Math.round((p[0] + rx * t) * 10) / 10, Math.round((p[1] + rz * t) * 10) / 10] };
  }
  return null;
}

/** Point p into way r after segment i (or onto the vertex within 0.5 m), flagged a junction -> its index. */
function insert(r, i, p) {
  const x = new Set(r.x || []);
  let k = [i, i + 1].find((j) => Math.hypot(r.p[j][0] - p[0], r.p[j][1] - p[1]) < 0.5);
  if (k === undefined) { k = i + 1; r.p.splice(k, 0, p); r.x = [...x].map((j) => (j >= k ? j + 1 : j)); } else r.x = [...x];
  if (!r.x.includes(k)) r.x.push(k);
  r.x.sort((m, n) => m - n);
  return k;
}

/** Ring r clipped to the side of line a-b where the signed distance is at least d (Sutherland-Hodgman). */
function clipSide(r, a, b, d) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L - d, out = [];
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([Math.round((p[0] + (q[0] - p[0]) * t) * 10) / 10, Math.round((p[1] + (q[1] - p[1]) * t) * 10) / 10]); }
  });
  return out.length > 2 ? out : null;
}

/** Point p inside ring r (even-odd). */
function inRing(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}

/** Apply edits ([{ says, builds, why, steps }]) to city (in place) -> [line per step]. */
export function applyMapEdits(city, edits) {
  const log = [];
  const find = (name) => { const hits = city.roads.filter((r) => wayName(r) === name); if (hits.length > 1) throw new Error(`map-edits: ${name} names ${hits.length} ways`); return hits[0]; };
  const freed = [];
  for (const e of edits) for (const [op, ...args] of e.steps) {
    if (op === 'pier') {
      const [p] = args, is = (city.piers ||= []).some((q) => JSON.stringify(q.p) === JSON.stringify(p));
      if (!is) city.piers.push({ p: p.map((q) => [...q]) });
      log.push(`${is ? 'skipped ' : ''}pier at ${p[0].map(r0).join(',')}${is ? ': in the map already' : ''}`);
      continue;
    }
    if (op === 'split') {
      const [name, a, b, w] = args, hits = city.buildings.filter((q) => q && (Array.isArray(name) ? q.p && inRing(name, q.p) : q.n === name));
      if (!hits.length) { log.push(`skipped split ${name}: no building ${Array.isArray(name) ? 'there' : 'of that name'}`); continue; }
      const n = hits.map((q) => {
        const ring = q.p[0][0] === q.p.at(-1)[0] && q.p[0][1] === q.p.at(-1)[1] ? q.p.slice(0, -1) : q.p;
        const parts = [clipSide(ring, a, b, w), clipSide(ring, b, a, w)].filter(Boolean);
        city.buildings.splice(city.buildings.indexOf(q), 1, ...parts.map((p) => ({ ...q, p })));
        return parts.length;
      });
      log.push(`split ${name}: ${n.join(' + ')} pieces`);
      continue;
    }
    if (op === 'snap') {
      const [name, at] = args, r = find(name), node = city.roads.flatMap((q) => q.p).find((p) => Math.round(p[0]) === at[0] && Math.round(p[1]) === at[1]);
      if (!r || !node) { log.push(`skipped snap ${name}: ${r ? 'no node there' : 'not in the map'}`); continue; }
      const i = Math.hypot(r.p[0][0] - at[0], r.p[0][1] - at[1]) < Math.hypot(r.p.at(-1)[0] - at[0], r.p.at(-1)[1] - at[1]) ? 0 : r.p.length - 1;
      if (Math.hypot(r.p[i][0] - at[0], r.p[i][1] - at[1]) > 15) { log.push(`skipped snap ${name}: its end is over 15 m away`); continue; }
      r.p[i] = [node[0], node[1]];
      log.push(`snap ${name} to ${at.join(',')}`);
      continue;
    }
    if (op === 'gap') {
      const [name, a, b] = args, r = find(name);
      if (!r) { log.push(`skipped gap ${name}: not in the map`); continue; }
      const on = (q) => r.p.slice(1).reduce((best, e, i) => { // the nearest point of the way: { k (segment i + t), p }
        const s = r.p[i], dx = e[0] - s[0], dz = e[1] - s[1], t = Math.max(0, Math.min(1, ((q[0] - s[0]) * dx + (q[1] - s[1]) * dz) / (dx * dx + dz * dz || 1)));
        const p = [s[0] + t * dx, s[1] + t * dz], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return d < best.d ? { d, k: i + t, p } : best;
      }, { d: Infinity });
      const [u, v] = [on(a), on(b)].sort((p, q) => p.k - q.k), i = Math.floor(u.k) + 1, j = Math.ceil(v.k);
      const xs = (lo, hi, sh) => (r.x || []).filter((k) => k >= lo && k < hi).map((k) => k + sh);
      const head = { ...r, p: [...r.p.slice(0, i), u.p], x: xs(0, i, 0) }, tail = { ...r, p: [v.p, ...r.p.slice(j)], x: xs(j, r.p.length, 1 - j) };
      for (const w of [head, tail]) if (!w.x.length) delete w.x;
      city.roads.splice(city.roads.indexOf(r), 1, head, tail);
      log.push(`gap ${name}: ${Math.round(Math.hypot(v.p[0] - u.p[0], v.p[1] - u.p[1]))} m out`);
      continue;
    }
    if (op === 'mapped') { log.push(`mapped ${args.join(', ')}: kept by tools/align-roads.mjs`); continue; }
    if (op === 'shape') {
      const [name, pts] = args, r = find(name), node = (q) => city.roads.flatMap((w) => (w === r ? [] : w.p)).find((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2);
      const ends = [node(pts[0]), node(pts.at(-1))];
      if (!r || !ends.every(Boolean)) { log.push(`skipped shape ${name}: ${r ? 'an end is on no other way' : 'not in the map'}`); continue; }
      freed.push(r.p[0], r.p.at(-1));
      r.p = [[...ends[0]], ...pts.slice(1, -1).map((p) => [...p]), [...ends[1]]];
      r.x = [0, r.p.length - 1];
      log.push(`shape ${name}`);
      continue;
    }
    const n = op === 'lanes' || op === 'bridge' || op === 'width' || op === 'viaduct' ? args[0] : 0, names = n ? args.slice(1) : args;
    const ways = names.map(find), missing = names.filter((n, i) => !ways[i]);
    if (missing.length) { log.push(`skipped ${op} ${missing.join(', ')}: not in the map`); continue; }
    if (op === 'drop') { for (const r of ways) { freed.push(...r.p); city.roads.splice(city.roads.indexOf(r), 1); } }
    else if (op === 'ground') for (const r of ways) { delete r.b; delete r.g; delete r.ly; }
    else if (op === 'extend') {
      const [a, b] = ways, at = [pk(a.p[0]), pk(a.p.at(-1))], bs = [pk(b.p[0]), pk(b.p.at(-1))];
      const e = at.findIndex((k) => bs.includes(k));
      if (e < 0) { log.push(`skipped ${op} ${names.join(' + ')}: they share no end`); continue; }
      const fwd = bs.indexOf(at[e]) === (e ? 0 : 1), q = fwd ? b.p : [...b.p].reverse(), m = q.length - 1; // b in a's direction
      const bx = (b.x || []).map((i) => (fwd ? i : m - i));
      a.x = e ? [...(a.x || []), ...bx.filter((i) => i > 0).map((i) => i + a.p.length - 1)] : [...bx.filter((i) => i < m), ...(a.x || []).map((i) => i + m)];
      a.p = e ? [...a.p, ...q.slice(1)] : [...q.slice(0, -1), ...a.p];
      if (!a.x.length) delete a.x;
      a.g = a.g || [0, 0]; a.g[e] = 1;
      city.roads.splice(city.roads.indexOf(b), 1);
    }
    else if (op === 'lanes') for (const r of ways) r.l = n;
    else if (op === 'width') for (const r of ways) r.w = n;
    else if (op === 'viaduct') for (const r of ways) r.vh = n;
    else if (op === 'bridge') for (const r of ways) { r.b = 1; r.ly = n; r.g = [0, 0]; }
    else if (op === 'join' || op === 'end') {
      const [a, b] = ways, c = crossing(a, b);
      if (!c) { log.push(`skipped ${op} ${names.join(' x ')}: they do not cross`); continue; }
      insert(b, c.j, c.p);
      const k = insert(a, c.i, c.p);
      if (op === 'end') { freed.push(...a.p.slice(k + 1)); a.p = a.p.slice(0, k + 1); a.x = a.x.filter((j) => j <= k); }
    } else throw new Error(`map-edits: unknown step ${op}`);
    log.push(`${op}${n ? ' ' + n : ''} ${names.join(op === 'join' || op === 'end' ? ' x ' : op === 'extend' ? ' + ' : ', ')}`);
  }
  // a node a dropped piece left: a junction only while three way ends still meet there (as the bake flags them)
  const deg = new Map();
  for (const r of city.roads) r.p.forEach((p, i) => deg.set(pk(p), (deg.get(pk(p)) || 0) + (i === 0 || i === r.p.length - 1 ? 1 : 2)));
  const loose = new Set(freed.map(pk).filter((k) => (deg.get(k) || 0) < 3));
  for (const r of city.roads) if (r.x && r.p.some((p) => loose.has(pk(p)))) { r.x = r.x.filter((i) => !loose.has(pk(r.p[i]))); if (!r.x.length) delete r.x; }
  return log;
}

if (isMain(import.meta.url)) {
  const [file, list] = process.argv.slice(2);
  const city = JSON.parse(fs.readFileSync(file, 'utf8')), edits = JSON.parse(fs.readFileSync(list, 'utf8')).edits;
  const log = applyMapEdits(city, edits);
  // not awaited at the top level: bake-map imports align-roads, which imports this module, and a top-level await here
  // would wait on itself (Node exits 13)
  const done = () => { fs.writeFileSync(file, JSON.stringify(city)); console.log(`${file}: ${edits.length} edits\n  ${log.join('\n  ')}`); };
  if (city.charted) import('./bake-map.mjs').then((m) => { city.ends = m.chartedEnds(city); done(); }); // a v2 map's ends, for the ways dropped
  else done();
}
