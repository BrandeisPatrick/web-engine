// Feed the offline placement pass the actual playable road widths, lots and
// reserved entrances. These come from the game so the two cannot drift apart.
import { readFileSync } from 'node:fs';
import { roadStyle } from '@vibe/engine/world';
import { addCorridors } from './index.js';
import { wayfinding } from './places.js';

const delta = JSON.parse(readFileSync(0, 'utf8'));
const city = JSON.parse(readFileSync(new URL('../../public/atlanta/map/city.json', import.meta.url)));
const split = city.roads.length;
const places = wayfinding(delta, true);
addCorridors(city, delta, places);
// A candidate can pass its geometric checks and still be set aside by
// wayfinding or a specially designed block. Only dress admitted plots.
function scene() {
  const roads = city.roads.map(r => {
    const { hw, sidewalk } = roadStyle(r);
    return { p: r.p, c: r.c, n: r.n, bridge: !!r.b, edge: hw + (sidewalk || 0) };
  });
  const buildings = city.buildings.map(({ p, t, atl, mh, metroPlot }) => {
    const out = { p, t, mh };
    if (t === 'retail' && metroPlot) out.plot = metroPlot;
    // Keep a straight way into established front yards.
    if (atl?.setback > 1) {
      const { x, z, nx, nz, d, w, setback } = atl;
      const end = d / 2 + Math.min(24, setback);
      out.yard = [[x, z], [x + nx * end, z + nz * end], Math.min(6, w / 2)];
    }
    return out;
  });
  const open = [...city.parks, ...city.water, ...city.plazas, ...city.parking];
  return { roads, split, buildings, open, rail: city.rail, signs: places.sites };
}

const result = process.argv.includes('--edge-lots')
  ? city.buildings.filter(b => b.edgeLot).map(b => b.metroPlot)
  : scene();
process.stdout.write(JSON.stringify(result));
