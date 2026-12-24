// Answers the map tools' Overpass queries from a file on disk (tools/osm-extract.py), for when the Overpass servers are
// out of reach or the area is too large to ask them for: OSM_EXTRACT=<file.ndjson.gz> node tools/bake-map.mjs ...
// Reads what those tools write: statements `node|way|relation|nwr[filters](south,west,north,east);` in one union, with
// the filters ["k"], ["k"="v"], ["k"!="v"], ["k"~"re"], ["k"!~"re"]; anything else throws. As Overpass, a way answers
// when a point of it is in the box or a segment crosses it, a relation when a member way does.
//   export async function localOverpass(file, query) -> { elements }
// From the command line (a city's own tool, which imports no toolchain): the query on stdin, the answer in a file:
//   OSM_EXTRACT=<file.ndjson.gz> node tools/osm-local.mjs --out=<answer.json> < <query>
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { isMain } from './cli.mjs';

const CELL = 0.01; // degrees: the index's squares
let loaded = null;
async function load(file) {
  const all = [], grid = new Map(), src = createReadStream(file);
  for await (const line of createInterface({ input: /\.gz$/.test(file) ? src.pipe(createGunzip()) : src, crlfDelay: Infinity })) {
    if (!line) continue;
    const e = JSON.parse(line), lines = e.type === 'node' ? [[e]] : e.type === 'way' ? [e.geometry] : e.members.filter((m) => m.geometry).map((m) => m.geometry);
    let s = Infinity, w = Infinity, n = -Infinity, x = -Infinity;
    for (const l of lines) for (const p of l) { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); x = Math.max(x, p.lon); }
    const o = { e, lines, bb: [s, w, n, x], i: all.length };
    all.push(o);
    for (let i = Math.floor(s / CELL); i <= Math.floor(n / CELL); i++) for (let k = Math.floor(w / CELL); k <= Math.floor(x / CELL); k++) {
      const c = `${i},${k}`; (grid.get(c) || grid.set(c, []).get(c)).push(o);
    }
  }
  return { all, grid };
}
function crosses(a, b, [s, w, n, e]) { // Liang-Barsky: does the segment touch the box
  let t0 = 0, t1 = 1;
  const dy = b.lat - a.lat, dx = b.lon - a.lon;
  for (const [p, q] of [[-dx, a.lon - w], [dx, e - a.lon], [-dy, a.lat - s], [dy, n - a.lat]]) {
    if (p === 0) { if (q < 0) return false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); if (t0 > t1) return false; }
  }
  return true;
}
const inBox = (o, b) => o.bb[0] <= b[2] && o.bb[2] >= b[0] && o.bb[1] <= b[3] && o.bb[3] >= b[1]
  && o.lines.some((l) => (l.length === 1 ? crosses(l[0], l[0], b) : l.some((p, i) => i > 0 && crosses(l[i - 1], p, b))));

export async function localOverpass(file, query) {
  loaded ||= load(file);
  const { all, grid } = await loaded, hit = new Set();
  const body = query.replace(/^\s*\[out:json\][^;]*;/, '').trim(), m = /^\(([\s\S]*)\);\s*out (?:body|body geom|geom);?$/.exec(body);
  if (!m) throw new Error(`osm-local: not a query it can answer from ${file}: ${body.slice(0, 160)}`);
  const rest = m[1].replace(/(node|way|relation|nwr)((?:\["[^"]+"(?:!?[=~]"[^"]*")?\])+)\(([-\d.,]+)\);/g, (_, type, fs, bb) => {
    const b = bb.split(',').map(Number), F = [...fs.matchAll(/\["([^"]+)"(?:(!?[=~])"([^"]*)")?\]/g)].map(([, k, op, v]) => {
      if (!op) return (t) => k in t;
      if (op === '=') return (t) => t[k] === v;
      if (op === '!=') return (t) => t[k] !== v;
      const re = new RegExp(v);
      return op === '~' ? (t) => k in t && re.test(t[k]) : (t) => !(k in t && re.test(t[k]));
    });
    const seen = new Set();
    for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) for (let k = Math.floor(b[1] / CELL); k <= Math.floor(b[3] / CELL); k++) {
      for (const o of grid.get(`${i},${k}`) || []) {
        if (seen.has(o)) continue;
        seen.add(o);
        if (!hit.has(o) && (type === 'nwr' || type === o.e.type) && F.every((f) => f(o.e.tags || {})) && inBox(o, b)) hit.add(o);
      }
    }
    return '';
  }).trim();
  if (rest) throw new Error(`osm-local: cannot read "${rest.slice(0, 160)}"`);
  return { elements: [...hit].sort((p, q) => p.i - q.i).map((o) => o.e), of: all.length };
}

if (isMain(import.meta.url)) {
  const out = (process.argv.find((a) => a.startsWith('--out=')) || '').slice(6), file = process.env.OSM_EXTRACT;
  if (!out || !file) { console.error('usage: OSM_EXTRACT=<file.ndjson.gz> node tools/osm-local.mjs --out=<answer.json> < <query>'); process.exit(1); }
  writeFileSync(out, JSON.stringify(await localOverpass(file, readFileSync(0, 'utf8'))));
}
