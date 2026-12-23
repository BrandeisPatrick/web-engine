// A house's outline as one box and the wings that stand out of it, which is what the residential kit can roof, light and
// lay a porch on. All lengths are whole quarter metres and the angle whole degrees, so a home packs into a few bytes.
//
//   shape(ring) -> { box: [x, z, w, d, angle], wings: [[side, from, to, out], ...], fit }
//
// u runs along the angle and v a quarter turn on. side: 0 the box's +v edge, 1 +u, 2 -v, 3 -u. from, to: along that edge,
// from its low end in u (sides 0, 2) or v (1, 3). fit: the ground both shapes cover as a share of what either covers.

import { LOT_UNIT as UNIT } from '../../src/world/Lots.js';

export { UNIT };
const RAD = Math.PI / 180;

export const area = (ring) => Math.abs(ring.reduce((s, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * z; }, 0)) / 2;

/** Whether a point lies inside a ring. */
export function covers(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}

/** The direction most of the walls keep to, in whole degrees from -45 to 44: the mean of the edges' angles taken four times round. */
export function bearing(ring) {
  let c = 0, s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length], l = Math.hypot(u - x, v - z), a = 4 * Math.atan2(v - z, u - x);
    c += l * l * Math.cos(a); s += l * l * Math.sin(a);
  }
  const a = Math.round(Math.atan2(s, c) / 4 / RAD);
  return a === 45 ? -45 : a;
}

// The part of a line of weights with the largest sum: [sum, first, last].
function best(line) {
  let top = [0, 0, -1], sum = 0, from = 0;
  for (let i = 0; i < line.length; i++) {
    if (sum <= 0) { sum = 0; from = i; }
    sum += line[i];
    if (sum > top[0]) top = [sum, from, i];
  }
  return top;
}

/** The same box and wings, turned so that its side f is the +v one: side 0, the front. */
export function turnedTo({ box: [x, z, w, d, angle], wings }, f) {
  return {
    box: [x, z, f % 2 ? d : w, f % 2 ? w : d, angle + [0, -90, 180, 90][f]],
    wings: wings.map(([side, p, q, out]) => {
      const to = (side - f + 4) % 4, long = side % 2 ? d : w, flip = to % 2 ? f > 1 : f === 1 || f === 2;
      return flip ? [to, long - q, long - p, out] : [to, p, q, out];
    }),
  };
}

/** @param {[number, number][]} ring in metres  @param {{ wings?: number, least?: number, grain?: number }} [o] most wings kept, smallest one in m2, quarter metres a cell */
export function shape(ring, { wings: most = 5, least = 3, grain = 1 } = {}) {
  const CELL = UNIT * grain;
  const angle = bearing(ring), c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
  const flat = ring.map(([x, z]) => [x * c + z * s, z * c - x * s]);
  const us = flat.map((p) => p[0]), vs = flat.map((p) => p[1]);
  const u0 = Math.floor(Math.min(...us) / CELL), v0 = Math.floor(Math.min(...vs) / CELL);
  const W = Math.ceil(Math.max(...us) / CELL) - u0, D = Math.ceil(Math.max(...vs) / CELL) - v0;
  // Ground outside costs three times what ground inside brings: a box may close a small notch, not a courtyard.
  const cells = Array.from({ length: D }, (_, j) => Array.from({ length: W }, (_, i) => (covers(flat, (u0 + i + 0.5) * CELL, (v0 + j + 0.5) * CELL) ? 1 : -3)));
  let main = [0, 0, 0, 0, 0];
  for (let a = 0; a < D; a++) {
    const line = new Array(W).fill(0);
    for (let b = a; b < D; b++) {
      for (let i = 0; i < W; i++) line[i] += cells[b][i];
      const [sum, l, r] = best(line);
      if (sum > main[0]) main = [sum, l, a, r + 1, b + 1];
    }
  }
  const [, l, t, r, b] = main;
  if (r <= l) return null;
  const at = (side, i, k) => (side === 0 ? cells[b + k]?.[i] : side === 2 ? cells[t - 1 - k]?.[i] : side === 1 ? cells[i]?.[r + k] : cells[i]?.[l - 1 - k]);
  const found = [];
  for (let side = 0; side < 4; side++) {
    const [from, to] = side % 2 ? [t, b] : [l, r], room = [D - b, W - r, t, l][side];
    const used = new Set();
    for (let turn = 0; turn < 2; turn++) {
      const line = new Array(to - from).fill(0);
      let wing = null;
      for (let k = 0; k < room; k++) {
        for (let i = from; i < to; i++) line[i - from] += used.has(i) ? -9 : at(side, i, k);
        const [sum, p, q] = best(line);
        if (sum > (wing?.[0] || 0)) wing = [sum, from + p, from + q + 1, k + 1];
      }
      if (!wing || wing[0] * CELL * CELL < least || (wing[2] - wing[1]) * grain < 6 || wing[3] * grain < 3) break;
      for (let i = wing[1]; i < wing[2]; i++) used.add(i);
      found.push([wing[0], side, wing[1], wing[2], wing[3]]);
    }
  }
  const kept = found.sort((p, q) => q[0] - p[0]).slice(0, most);
  // What both cover, for the report and for turning down an outline no box can stand for.
  let both = 0, inside = 0, drawn = 0;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const is = cells[j][i] > 0, on = (i >= l && i < r && j >= t && j < b) || kept.some(([, side, p, q, out]) => (side === 0 ? j >= b && j < b + out && i >= p && i < q : side === 2 ? j < t && j >= t - out && i >= p && i < q : side === 1 ? i >= r && i < r + out && j >= p && j < q : i < l && i >= l - out && j >= p && j < q));
    inside += is; drawn += on; both += is && on;
  }
  const x = u0 + (l + r) / 2, z = v0 + (t + b) / 2;
  return {
    box: [Math.round((x * c - z * s) * grain), Math.round((x * s + z * c) * grain), (r - l) * grain, (b - t) * grain, angle],
    wings: kept.map(([, side, p, q, out]) => [side, p - (side % 2 ? t : l), q - (side % 2 ? t : l), out].map((n, i) => (i ? n * grain : n))),
    fit: both / (inside + drawn - both),
  };
}
