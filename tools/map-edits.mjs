// A city's designed map (docs/WORLD_STANDARD.md rule 0): the edits a level designer makes to the baked map where a
// mapped piece cannot be built so that it makes sense, applied to city.json so the game, the corner map, traffic and
// every check see one map. The list is data in the city's own folder (samples/<city>/map-edits.json), each edit with
// what the map says, what the game builds and why, and its steps on the map's ways. A way is named by its class and its
// two ends rounded to the metre ("motorway_link 1150,346>1146,252"). Steps:
//   ["drop", way...]     the way is not built; a node it leaves with fewer than three way ends is no junction any more
//   ["ground", way...]   a way tagged bridge is built on the ground
//   ["extend", a, b]     bridge way a takes in ground way b, which continues it from a shared end: one deck runs on
//                        over b's length (the standard's rules solve its heights) and meets the ground at b's far end
//   ["join", a, b]       where way a crosses way b the two meet at a junction (a node in both)
//   ["end", a, b]        way a ends where it crosses way b, at a junction
//   ["lanes", n, way...] the way has n lanes (a ramp whose second lane came from a dropped one)
// A step whose way is not in the map is reported and skipped (an edit already applied, or a re-bake that moved it):
// run it again after a re-bake, after tools/fit-roads.mjs.
//   node tools/map-edits.mjs samples/public/atlanta/map/city.json samples/atlanta-drive/map-edits.json
import fs from 'node:fs';
import { isMain } from './cli.mjs';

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

/** Apply edits ([{ says, builds, why, steps }]) to city (in place) -> [line per step]. */
export function applyMapEdits(city, edits) {
  const log = [];
  const find = (name) => { const hits = city.roads.filter((r) => wayName(r) === name); if (hits.length > 1) throw new Error(`map-edits: ${name} names ${hits.length} ways`); return hits[0]; };
  const freed = [];
  for (const e of edits) for (const [op, ...args] of e.steps) {
    const n = op === 'lanes' ? args[0] : 0, names = op === 'lanes' ? args.slice(1) : args;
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
  fs.writeFileSync(file, JSON.stringify(city));
  console.log(`${file}: ${edits.length} edits\n  ${log.join('\n  ')}`);
}
