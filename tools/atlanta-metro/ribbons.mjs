// The cutback at an exit includes the taper and the acceleration lane.
// Keep new buildings, parking and shops outside the entire paved ribbon.
import { readFileSync } from 'node:fs';
import { prep, roadStyle } from '../../src/world/RoadNetwork.js';
import { shapeMerges, profileAt } from '../../src/world/RoadMerges.js';

const ways = JSON.parse(readFileSync(0, 'utf8'));
const ramps = ways.filter(r => r.o && /^(motorway|trunk)(_link)?$/.test(r.c) && r.p?.length > 1)
  .map(r => ({ r, pts: r.p, flags: r.p.map(() => 0), st: roadStyle(r), bridge: !!r.b || r.ly > 0 }));
shapeMerges(ramps);
const quads = [];
for (const R of ramps) {
  const { s, m } = prep(R.pts);
  const at = (i, side) => {
    const [x,z] = R.pts[i], [nx,nz] = m[i];
    const [shift,left,right] = profileAt(R, s[i], side);
    return [shift - R.st.hw - left, shift + R.st.hw + right].map(d => [x + nx*d, z + nz*d]);
  };
  for (let i=1; i<R.pts.length; i++) quads.push([...at(i-1,1), ...at(i,-1).reverse()]);
}
process.stdout.write(JSON.stringify(quads));
