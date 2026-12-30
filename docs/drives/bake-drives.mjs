// node docs/drives/bake-drives.mjs [--check]
// Bake centre lines and a compact approach skyline. Keep the road graph
// and its routing cost out of a phone launch.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { city, graph, plan } from './route-study.mjs';
import { loadCity } from '../../tools/map/cities.mjs';

const definitions = JSON.parse(readFileSync(new URL('routes.json', import.meta.url)));
const file = new URL('../../samples/shared/drives/network.json', import.meta.url);
const lines = {}, cities = [], approaches = [], lanes = {};
let rails;
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Most clustered high-rise district, independently of each map's origin.
// Retain one silhouette per block, including the measured tower height.
function skyline(map) {
  const towers = map.buildings.filter(b => b.h > 42 && b.p?.length).map(b => {
    const xs = b.p.map(p => p[0]), zs = b.p.map(p => p[1]);
    const a = Math.min(...xs), c = Math.max(...xs), e = Math.min(...zs), f = Math.max(...zs);
    return [(a + c) * .5, (e + f) * .5, Math.round(b.h), Math.round(Math.sqrt((c - a) * (f - e)))];
  }).sort((a, b) => b[2] - a[2]);
  const scores = towers.slice(0, 40).map(p => [p, towers.reduce((v, q) => v + q[2] * Math.max(0, 1 - length(p, q) / 1550), 0)]);
  const [[centre]] = scores.sort((a, b) => b[1] - a[1]), result = [];
  for (const tower of towers) {
    if (length(tower, centre) > 1550 || result.some(p => length(p, tower) < 104)) continue;
    result.push(tower);
    if (result.length === 84) break;
  }
  return result.map(([x, z, h, w]) => [Math.round(x - centre[0]), Math.round(z - centre[1]), h, w]);
}

function cut(path, from = 0, to = Infinity) {
  const pts = [];
  let s = 0;
  for (let i = 1; i < path.length && s < to; i++) {
    const a = path[i - 1], b = path[i], d = length(a, b);
    if (s + d > from && d > 0) {
      const at = m => a.map((v, j) => +(v + (b[j] - v) * ((m - s) / d)).toFixed(2));
      if (!pts.length) pts.push(at(from));
      pts.push(s + d > to ? at(to) : b);
    }
    s += d;
  }
  return pts;
}

for (const key of new Set(definitions.map(d => d.city))) {
  const { id, name, page, frame } = loadCity(key);
  const map = city(key), g = graph(map, key === 'miami' ? r => r.n === 'Ocean Drive' : null);
  // Approximate the free-drive start times for the approach on the highway.
  const hour = { atlanta: 'Late sun', miami: 'Dusk', chicago: 'Morning', nyc: 'Evening' }[id];
  cities.push({ id, name, page, frame, hour, skyline: skyline(map) });
  if (key === 'miami') {
    // The shipped airport pin faces out of the map on a divided freeway.
    // In this preview start on the matching inbound carriageway. Project
    // onto the real segment instead of routing across the median.
    const pin = map.starts.find(s => s.name === 'Airport approach');
    const [x, z] = pin.p;
    let best = 25, fix;
    for (const { r, p, q, L } of g.edges) {
      if (r.n !== 'Dolphin Expressway' || !r.o) continue;
      const u = (q[0] - p[0]) / L, v = (q[1] - p[1]) / L;
      if (u * Math.sin(pin.h) + v * Math.cos(pin.h) < .97) continue;
      const d = Math.min(L, Math.max(0, (x - p[0]) * u + (z - p[1]) * v));
      const a = p[0] + d * u, b = p[1] + d * v, gap = Math.hypot(a - x, b - z);
      if (gap >= best) continue;
      best = gap;
      fix = { city: key, name: pin.name, p: [+a.toFixed(2), +b.toFixed(2)], h: +Math.atan2(-u, -v).toFixed(5) };
    }
    assert.ok(fix);
    approaches.push(fix);
  }
  if (map.el) {
    // The actual elevated tracks above the three streets, including
    // the curved approaches to Wabash and Van Buren.
    const track = graph({ roads: map.el.map(t => ({ p: t.p, c: 'primary' })) });
    const stations = [[-1280, -355], [-40, -359], [285, 40], [297, 570], [-149, 625]];
    rails = plan(track, stations.map(p => ['', ...p])).path;
    assert.ok(rails?.length);
  }
  for (const d of definitions.filter(d => d.city === key)) {
    const { path, fail } = plan(g, d.via, d.names);
    assert.ok(path, fail);
    let p = path;
    if (d.id === 'nyc-hudson') p = cut(p, 1760, 4760);
    if (d.id === 'chi-lake') p = cut(p, 1810, 5810);
    if (d.id === 'mia-ocean') {
      // The two ends of Ocean through 5th are 18 m apart. The OSM graph
      // sends through traffic west and back along the curved turn pocket.
      // Keep the driver on the straight line across the paved intersection.
      const turn = p.findIndex(([x, z]) => x < 450 && z < 430);
      const resume = p.findIndex(([x, z]) => z < 410 && x > 458);
      assert.ok(turn > 0 && resume > turn && length(p[turn - 1], p[resume]) < 20);
      p = [...p.slice(0, turn), ...p.slice(resume)];
      p = p.slice(0, p.findIndex(([x, z], i) => i > 0 && z < -940 && x < p[i - 1][0] - 8));
    }
    lines[d.id] = p;
    // The centre of a one-way can be the only car lane between bike lanes,
    // or the stripe between two car lanes. Record the transitions.
    let s = 0;
    for (let i = 1; i < p.length; i++) {
      const way = g.nodes.get(p[i - 1].join())?.find(e => e.v === p[i].join())?.r;
      const end = s + length(p[i - 1], p[i]);
      if (way?.o && (way.l === 1 || way.l === 2)) {
        const spans = lanes[d.id] ||= [], last = spans.at(-1);
        // A raised deck has guardrails up to the seam. Keep the car
        // centred until the new deck is wide enough to change lanes.
        const deck = way.l === 2 && !!way.b;
        if (last?.[1] === Math.round(s) && last[2] === way.l && !!last[3] === deck) last[1] = Math.round(end);
        else spans.push([Math.round(s), Math.round(end), way.l, ...(deck ? [1] : [])]);
      }
      s = end;
    }
    if (d.id === 'atl-mountain') {
      const long = map.roads.filter(r => r.n === d.names[0]).sort((a, b) => b.p.length - a.p.length)[0];
      lines['atl-lightshow'] = cut(long.p, 243, 888);
    }
  }
}
for (const [id, points] of Object.entries(lines)) {
  const m = points.reduce((d, p, i) => i ? d + length(points[i - 1], p) : 0, 0);
  console.log(id.padEnd(16), Math.round(m), 'm', points.length, 'points', points[0], points.at(-1));
}
const data = '{\n  "cities": ' + JSON.stringify(cities) + ',\n  "approaches": ' + JSON.stringify(approaches) + ',\n  "lanes": ' + JSON.stringify(lanes) + ',\n  "rails": ' + JSON.stringify(rails) + ',\n  "lines": {\n' + Object.entries(lines).map(([id, p]) => '    "' + id + '": ' + JSON.stringify(p)).join(',\n') + '\n  }\n}\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), data);
else writeFileSync(file, data);
