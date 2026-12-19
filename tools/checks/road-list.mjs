// A city's freeway roads inside a box, as the world builds them (no browser): class, length, half width, lanes, lane
// width, shoulders (left, right), and for a deck its foot zones and its clearance over the ground from end to end.
// It answers "why has this carriageway no shoulder?" (the map's fitted width leaves none: docs/WORLD_STANDARD.md 10.1)
// and "where does this deck begin?" (RoadPieces.js puts an expansion joint where the clearance passes 0.25 m).
//   node --import ./test/helpers/dom-shim.mjs tools/checks/road-list.mjs <city> x0,z0,x1,z1 (bake frame) [--all (every marked road)]
import { isMain } from '../cli.mjs';
import { cityWorld, parseArgs } from './lib.mjs';

export async function roadList(city, [x0, z0, x1, z1], all = false) {
  const { world } = await cityWorld(city), o = world.offset || { x: 0, z: 0 }, rows = [];
  const inside = (p) => p[0] + o.x > x0 && p[0] + o.x < x1 && p[1] + o.z > z0 && p[1] + o.z < z1;
  for (const R of world.net.list) {
    if (!R.pp || R.filler || (all ? !R.st.markings : R.st.markings !== 2) || !R.pts.some(inside)) continue;
    const a = R.pts[0], b = R.pts[R.pts.length - 1], clr = R.bridge && R.hg ? R.hs.map((h, i) => h - R.hg[i]) : null;
    rows.push(`${R.st.cls.padEnd(14)} L ${R.pp.L.toFixed(0).padStart(4)}  hw ${R.st.hw.toFixed(2)}  lanes ${R.st.lanes} x ${R.st.laneW.toFixed(2)}  shoulders ${R.st.sh.map((v) => v.toFixed(2)).join(', ')}`
      + `  ${(a[0] + o.x).toFixed(0)},${(a[1] + o.z).toFixed(0)} to ${(b[0] + o.x).toFixed(0)},${(b[1] + o.z).toFixed(0)}`
      + (R.bridge ? `  deck, foot zones ${(R.zone || [0, 0]).map((v) => v.toFixed(0)).join(', ')}` + (clr ? `, clearance ${clr[0].toFixed(1)} to ${clr[clr.length - 1].toFixed(1)} (highest ${Math.max(...clr).toFixed(1)})` : '') : ''));
  }
  return rows;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(), [city, box] = args._ || [];
  if (!city || !box) { console.error('usage: road-list.mjs <city> x0,z0,x1,z1 [--all]'); process.exit(1); }
  const rows = await roadList(city, box.split(',').map(Number), !!args.all);
  console.log(rows.join('\n'));
  process.exit(0);
}
