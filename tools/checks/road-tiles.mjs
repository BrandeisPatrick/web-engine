// What a road tile costs to build (docs/CHECKS.md, "What a road tile costs"): a city's world in Node as its game builds
// the roads (lib.mjs cityWorld; another commit's src folder with --src), then every road tile of its surface built
// again through RoadPaving's own steps (build(): the generator a TileStreamer runs over frames, 0.5 ms a step), three
// times, the fastest kept. Per city: the tiles, their time in all, the slowest tile, the steps, the longest step and the
// steps past 2 ms (a step runs inside one frame). --drop builds them as play does, after the first update has let the
// load's scratch and the road plan go (MapWorld._dropLoadScratch). CPU only, a few seconds a city; numbers move with
// the machine and with other work on it: compare runs of one machine, base and tip in turn.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/road-tiles.mjs [city ...] [--drop] [--src=dir] [--json=out.json]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, cityWorld, CITY_PAGE, formatTable } from './lib.mjs';

const a = parseArgs(), rows = [];
for (const k of ['info', 'warn']) console[k] = () => {};
for (const city of a._.length ? a._ : Object.keys(CITY_PAGE)) {
  const { world } = await cityWorld(city, a.src ? path.resolve(String(a.src)) : undefined), P = world.net.paving, tiles = [];
  world.group.traverse((m) => { if (m.isMesh && m.name === 'roads') tiles.push(m.userData.tile); });
  if (a.drop) world._dropLoadScratch();
  const T = tiles.map((t) => { // the fastest of three builds: its time, its steps, its longest step, its steps past 2 ms
    let best = null;
    for (let r = 0; r < 3; r++) {
      const b = { ms: 0, steps: 0, longest: 0, over2: 0 }, it = P.build(t.minX, t.minZ, t.maxX, t.maxZ);
      for (let done = false; !done;) { const t0 = performance.now(); done = !!it.next().done; const d = performance.now() - t0; b.ms += d; b.steps++; b.longest = Math.max(b.longest, d); if (d > 2) b.over2++; }
      if (!best || b.ms < best.ms) best = b;
    }
    return best;
  });
  const sum = (k) => T.reduce((s, b) => s + b[k], 0), max = (k) => Math.max(...T.map((b) => b[k]));
  rows.push({ city, tiles: T.length, 'ms in all': Math.round(sum('ms')), 'slowest tile ms': +max('ms').toFixed(1), steps: sum('steps'), 'longest step ms': +max('longest').toFixed(2), 'steps > 2 ms': sum('over2') });
}
console.log(`road tiles${a.drop ? ' after the drop' : ''}, ${a.src || 'src'}\n${formatTable(rows)}`);
if (a.json) fs.writeFileSync(String(a.json), JSON.stringify(rows));
process.exit(0);
