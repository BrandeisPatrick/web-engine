// All distances are along the road centre in metres. A positive lateral
// distance is the driver's right. The bake origin moves once per city load.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const distance = m => m >= 1000 ? (Math.round(m / 100) / 10).toFixed(1) + ' km' : Math.round(m) + ' m';

export function road(points, offset = { x: 0, z: 0 }) {
  const path = points.map(([x, z]) => [x - offset.x, z - offset.z]);
  const segments = [], turns = [];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1], [a, b] = path[i];
    const d = Math.hypot(a - x, b - z);
    if (d < .01) throw new Error('Drive needs distinct consecutive points');
    const ux = (a - x) / d, uz = (b - z) / d, prev = segments.at(-1);
    if (prev) {
      const angle = Math.atan2(prev.ux * uz - prev.uz * ux, prev.ux * ux + prev.uz * uz);
      if (Math.abs(angle) > .82) turns.push({ s: length, angle });
    }
    segments.push({ x, z, ux, uz, s: length, d, index: i });
    length += d;
  }
  function at(s, side = 0) {
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].s <= s) lo = mid; else hi = mid - 1;
    }
    const seg = segments[lo], { ux, uz } = seg, d = s - seg.s;
    return { x: seg.x + ux * d - uz * side, z: seg.z + uz * d + ux * side, ux, uz, h: Math.atan2(-ux, -uz), index: seg.index };
  }
  function nearest(p, from = 0, to = length) {
    let best = Infinity, s = 0;
    for (const e of segments) {
      if (e.s > to) break;
      if (e.s + e.d < from) continue;
      const x = p.x - e.x, z = p.z - e.z;
      const d = clamp(x * e.ux + z * e.uz, Math.max(0, from - e.s), Math.min(e.d, to - e.s));
      const dsq = (x - e.ux * d) ** 2 + (z - e.uz * d) ** 2;
      if (dsq < best) { best = dsq; s = e.s + d; }
    }
    return { s, away: Math.sqrt(best) };
  }
  return { path, turns, length, at, nearest };
}

// areaDrive reloads within 440 m of an edge. Even the smallest area leaves
// a full block for a missed turn, plus room for a rolling start and finish.
export function driveBox(path, margin = 560) {
  const xs = path.map(p => p[0]), zs = path.map(p => p[1]);
  return { minX: Math.min(...xs) - margin, maxX: Math.max(...xs) + margin,
    minZ: Math.min(...zs) - margin, maxZ: Math.max(...zs) + margin };
}

// Look only in the neighbourhood of the last good projection. The finish
// of the park loop is just across the junction from its start.
export function guidance(line) {
  let s = 0, finished = false;
  return {
    get metres() { return s; },
    get finished() { return finished; },
    step(p) {
      const near = line.nearest(p, s - 72, s + 72), off = near.away > 23;
      if (!off && !finished) s = near.s;
      const left = line.length - s, a = line.at(s);
      if (!off && left < 8) finished = true;
      const turn = line.turns.find(t => t.s > s + 1);
      const hint = off ? 'Rejoin route' : turn && turn.s - s < 185
        ? (turn.angle < 0 ? 'Left' : 'Right') + ' in ' + distance(turn.s - s)
        : distance(left) + ' left';
      return { hint, off, path: [[a.x, a.z], ...line.path.slice(a.index)], finished };
    },
  };
}
