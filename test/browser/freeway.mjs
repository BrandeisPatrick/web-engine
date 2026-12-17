// Rebuild the lane profiles from the game's road data outside the timed
// drive. RoadNetwork drops the construction plan after loading. Raw map
// centrelines alone put the driver on the shoulder when a motorway widens.
import { prep, roadStyle } from '../../src/world/RoadNetwork.js';
import { profileAt, shapeMerges, throughLanes } from '../../src/world/RoadMerges.js';

export function highwayPlan(ways) {
  const cls = ways.some(r => r.c === 'motorway') ? 'motorway' : 'trunk';
  const roads = ways.map(r => ({ r, st: roadStyle(r), pts: r.p, flags: r.p.map(() => 0),
    bridge: !!(r.b || r.ly > 0), filler: !!r.filler }));
  shapeMerges(roads);
  const segments = roads.filter(({ st }) => st.base === cls).map(R => {
    const { st, r } = R, pieces = [];
    // Follow the original link between its shared nodes. A shaped ramp
    // ends beside the carriageway, at the start of an auxiliary lane.
    const pts = st.link ? r.p : R.pts, { s } = prep(pts);
    const runs = throughLanes(R, s) || [{ start: 0, end: pts.length - 1, left: 0, right: 0 }];
    for (const { start, end, left, right } of runs) {
      const first = -st.hw + st.sh[0] + (left + 0.5) * st.laneW;
      const off = (j, side) => first + (st.link ? 0 : profileAt(R, s[j], side)[0]);
      for (let i = start; i < end; i++) {
        pieces.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0,
          st.lanes - left - right, st.laneW, off(i, 1), off(i + 1, -1)]);
      }
    }
    return { c: r.c, n: r.n, p: r.p, pieces };
  });
  return { cls, segments };
}

export async function freewayForDrive(page) {
  const ways = await page.evaluate(() => window.__sample.game.world.data.roads.filter(r =>
    r?.o && r.p?.length > 1 && /^(motorway|trunk)(_link)?$/.test(r.c)));
  return highwayPlan(ways);
}
