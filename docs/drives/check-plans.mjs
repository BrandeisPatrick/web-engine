// node docs/drives/check-plans.mjs [--write] [--regions]
// Check both route preferences from every named start on the four baked
// maps to every drive entrance and highway exit in the same city.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { city } from './route-study.mjs';
import { RouteGuide } from '../../samples/shared/travel/routes.js';
import { drives, cities, exit, inbound } from '../../samples/shared/drives/catalog.js';
import { connect } from '../../samples/shared/drives/overview.js';
import { driveBox } from '../../samples/shared/drives/road.js';
import { MapRegions } from '@vibe/engine/world';
import { AREA, areaDrive } from '../../samples/shared/travel/area.js';
import { splitMap } from '../../tools/split-map.mjs';

const out = new URL('../../samples/shared/drives/approaches/', import.meta.url);
const write = process.argv.includes('--write');
if (write) mkdirSync(out, { recursive: true });
const main = r => /^(motorway|trunk|primary)$/.test(r.c);
let checked = 0, reduced = 0, tiled = 0;
const failures = [];
for (const c of cities) {
  const map = city(c.id), planner = new RouteGuide(map.roads);
  const starts = map.starts.map(s => {
    const place = inbound(c, s);
    assert.ok(Math.hypot(place.p[0] - s.p[0], place.p[1] - s.p[1]) < 25);
    return place;
  });
  const entrances = [
    ...drives.filter(d => d.city === c).map(d => [d.id, d.start, driveBox(d.points)]),
    ...cities.filter(t => t !== c).map(t => ['exit-' + t.id, exit(c.id, t.id)]),
  ].map(([name, { x, z, h }, box]) => ({ name, p: [x, z], h, box }));
  const finishes = drives.filter(d => d.city === c).map(d => ({ name: 'end-' + d.id, p: d.points.at(-1), box: driveBox(d.points) }));
  const sources = [...starts, ...entrances, ...finishes];
  const pins = new Set(), used = new Set();
  for (const from of sources) {
    const { s } = planner._near(...from.p, from.h);
    for (const node of [s.a, s.b]) pins.add(node.p.join());
  }
  function check(guide, phone = false) {
    for (const goal of entrances) for (const streets of [true, false]) {
      guide.select(goal, streets);
      for (const from of sources) {
        if (from === goal) continue;
        const plan = guide.from(...from.p, from.h);
        const end = plan?.path.at(-1);
        if (!end || !Number.isFinite(plan.distance) || Math.hypot(end[0] - goal.p[0], end[1] - goal.p[1]) > 4) {
          failures.push([c.id, from.name, goal.name, streets ? 'City streets' : 'Fastest', phone ? 'phone' : 'full']);
        }
        if (phone) reduced++;
        else {
          for (const point of plan?.path || []) used.add(point.join());
          checked++;
        }
      }
    }
  }
  check(planner);
  // Atlanta already retains every street in metro/regions.js. For the
  // others also check the worst case, without even the nearby area tiles.
  if (c.id !== 'atlanta') {
    const links = map.roads.filter(r => !main(r) && !r.filler && r.p.some((p, i) =>
      pins.has(p.join()) || i && used.has(p.join()) && used.has(r.p[i - 1].join())))
      .map(r => [r.c, r.n || '', +!!r.o, +!!r.b, r.l || 0, r.p]);
    const url = new URL(c.id + '.json', out);
    if (write) writeFileSync(url, '[\n' + links.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
    const saved = JSON.parse(readFileSync(url, 'utf8'));
    assert.ok(JSON.stringify(saved) === JSON.stringify(links), c.id + ' route links need --write');
    check(new RouteGuide(connect(map.roads.filter(main), saved, { x: 0, z: 0 })), true);
    if (process.argv.includes('--regions')) {
      // The real split, grid selection and spawn-frame shift. Only roads
      // enter the routing graph, so skip splitting the other layers.
      const { index, regions } = splitMap({ roads: map.roads }, { far: false });
      const size = index.region;
      const over = (i, a, b) => Math.max(0, Math.min((i + 1) * size, b) - Math.max(i * size, a)) / size;
      const cells = box => Object.keys(index.regions).map(key => {
        const [i, j] = key.split('_').map(Number);
        return [key, over(i, box.minX, box.maxX) * over(j, box.minZ, box.maxZ)];
      });
      for (const from of sources) {
        const tile = new MapRegions(index, { url: 'map/index.json',
          load: async f => JSON.parse(regions.get(f.split('/').at(-1).split('.')[0])) });
        const [x, z] = from.p, at = { x, z, heading: from.h ?? 0 };
        const area = areaDrive({}, { key: c.page, area: AREA.small, saved: null });
        const fit = from.box || area.fit(at, b => cells(b).reduce((v, [k, ratio]) => v + index.regions[k].n.roads * ratio, 0));
        await Promise.all(cells(fit).filter(([, overlap]) => overlap > 0).map(([key]) => tile.get(key)));
        area.configure({ roads: tile.assemble().roads, bounds: map.bounds }, at, fit);
        const guide = new RouteGuide(connect(area.roads, saved, at));
        for (const goal of entrances) for (const streets of [false, true]) {
          if (from === goal) continue;
          const dest = { ...goal, p: [goal.p[0] - x, goal.p[1] - z] };
          guide.select(dest, streets);
          const end = guide.from(0, 0, from.h)?.path.at(-1);
          if (!end || Math.hypot(end[0] - dest.p[0], end[1] - dest.p[1]) > 4) failures.push([c.id, from.name, goal.name, 'tiles']);
          tiled++;
        }
      }
    }
  }
  console.log(c.name, map.starts.length, 'named starts,', entrances.length, 'new destinations');
}
console.log(checked, 'full-map routes,', reduced, 'phone overview routes,', tiled, 'regional routes,', failures.length, 'failed');
if (failures.length) console.error(failures.slice(0, 16));
assert.equal(failures.length, 0);
