// The map's junctions are shared vertices, not every crossing in plan view (a
// motorway on a bridge passes over the local street). Route against the same
// centre lines as the simulation, respecting one-way lanes and signed ramps.
import { MinHeap } from '@vibe/engine/physics';

const drive = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/;
const factor = { motorway: 0.6, trunk: 0.85, primary: 1, secondary: 1.08, tertiary: 1.17, motorway_link: 0.98 };

// The four original downtown starts predate the id field. Links to them use
// the same slugs for the start and the destination.
export function findPlace(starts, id) {
  if (!id) return undefined;
  return starts.find(p => (p.id || p.name.toLowerCase().replaceAll(' ', '-')) === id);
}

export class RouteGuide {
  constructor(roads) {
    const points = new Map();
    this.segments = [];
    const node = p => {
      const key = p.join(',');
      if (!points.has(key)) points.set(key, { p, arrivals: [], cost: Infinity });
      return points.get(key);
    };
    for (const r of roads) {
      if (!drive.test(r.c) || r.filler) continue;
      const w = factor[r.c] ?? 1.4;
      for (let i = 1; i < r.p.length; i++) {
        const a = node(r.p[i - 1]), b = node(r.p[i]);
        const x = b.p[0] - a.p[0], z = b.p[1] - a.p[1], length = Math.hypot(x, z);
        if (length < 0.05) continue;
        const s = { a, b, x: x / length, z: z / length, length, w, one: !!r.o, freeway: r.c.startsWith('motorway'), bridge: !!r.b, name: r.n };
        this.segments.push(s);
        b.arrivals.push(s);
        if (!s.one) a.arrivals.push(s);
      }
    }
    this.nodes = [...points.values()];
  }

  _near(x, z, heading, y) {
    let best, score = Infinity;
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    for (const s of this.segments) {
      const u = x - s.a.p[0], v = z - s.a.p[1], d = Math.min(s.length, Math.max(0, u * s.x + v * s.z));
      const dx = u - d * s.x, dz = v - d * s.z;
      let cost = dx * dx + dz * dz;
      if (cost >= score) continue;
      const dot = s.x * fx + s.z * fz;
      if (Number.isFinite(heading)) cost += 24 * (1 - (s.one ? dot : Math.abs(dot)));
      if (Number.isFinite(y) && (y > 3) !== s.bridge) cost += 55;
      if (cost < score) {
        score = cost;
        best = { s, d, p: [x - dx, z - dz] };
      }
    }
    return best;
  }

  // One reverse Dijkstra per selection. A missed turn only changes where we
  // enter the existing tree. Never join either end to the centre of a bridge.
  select(place, streets = false) {
    if (this.place === place && this.streets === streets) return;
    this.place = place; this.streets = streets;
    const heap = new MinHeap();
    const relax = (p, cost, next, via) => {
      if (cost >= p.cost) return;
      p.cost = cost; p.next = next; p.via = via;
      heap.push(cost, p);
    };
    for (const p of this.nodes) { p.cost = Infinity; p.next = p.via = null; }
    const { s, d } = this.goal = this._near(place.p[0], place.p[1], place.h);
    relax(s.a, d * s.w, null, s);
    if (!s.one) relax(s.b, (s.length - d) * s.w, null, s);
    while (heap.size) {
      const u = heap.pop();
      if (u.cost < heap.lastKey) continue;
      // If already on the freeway, route to the next exit. Otherwise prefer
      // surface streets even where a pair of short ramps would be faster.
      for (const e of u.arrivals) {
        const cost = streets && e.freeway ? 100000 + e.length : e.length * e.w;
        relax(e.a === u ? e.b : e.a, u.cost + cost, u, e);
      }
    }
  }

  from(x, z, heading, y) {
    if (!this.goal) return null;
    const { s, d, p } = this._near(x, z, heading, y);
    const g = this.goal, path = [p], names = [];
    let distance = 0, freeway = 0;
    const add = (point, via) => {
      const last = path[path.length - 1], length = Math.hypot(last[0] - point[0], last[1] - point[1]);
      if (length < 0.01) return;
      path.push(point);
      if (via.name && names.at(-1) !== via.name) names.push(via.name);
      distance += length;
      if (via.freeway) freeway += length;
    };
    if (s !== g.s || (s.one && d > g.d)) {
      let u = !s.one && s.a.cost + d * s.w < s.b.cost + (s.length - d) * s.w ? s.a : s.b;
      if (!Number.isFinite(u.cost)) return null;
      add(u.p, s);
      while (u.next) { add(u.next.p, u.via); u = u.next; }
    }
    add(g.p, g.s);
    return { path, distance, names, freeway };
  }
}
