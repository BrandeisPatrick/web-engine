// A road ribbon's numbers (RoadNetwork.js packRibbon) kept small between the tiles that draw it: foldRibbon(F) ->
// unfoldRibbon gives the same doubles back, to the bit. Left out is what the points say again: the arc length and the
// mitre of a vertex where they are what its neighbours give (kept where not: a road's joined ends, an eased joint),
// and a segment's edges where they are the segment's before. Atlanta: 14 MB of ribbons, 7 folded.
//
// F: HEAD numbers (points n, junctions, flags: 1 heights, 2 foot zone, 4 edges ...), n x [x, z, arc, mitre x, mitre z],
// n heights, n zone marks, (n - 1) x 6 edges (10 with joints: RoadNetwork.js segEdges), the rest. Folded: the head, n x [x, z], the vertices kept [count, then
// vertex, arc, mitre x, mitre z ...], heights and marks, the edges kept [count, then segment, its numbers ...], the rest.
const HEAD = 14, HEIGHTS = 1, ZONE = 2, EDGES = 4, JOINTS = 64;

/** Vertex i's arc length and mitre by F's points and the vertex before it, into v. */
function vertex(F, n, i, v) {
  const o = HEAD + 5 * i, x = F[o], z = F[o + 1];
  let ax = 0, az = 0, bx = 0, bz = 0; // the ways in and out
  if (i > 0) { ax = x - F[o - 5]; az = z - F[o - 4]; const l = Math.hypot(ax, az) || 1e-6; ax /= l; az /= l; v[0] = F[o - 3] + l; } else v[0] = 0;
  if (i < n - 1) { bx = F[o + 5] - x; bz = F[o + 6] - z; const l = Math.hypot(bx, bz) || 1e-6; bx /= l; bz /= l; } else { bx = ax; bz = az; }
  if (i === 0) { ax = bx; az = bz; }
  let mx = -az + -bz, mz = ax + bx;
  const l = Math.hypot(mx, mz);
  if (l < 1e-3) { mx = -bz; mz = bx; } else { mx /= l; mz /= l; }
  const k = 1 / Math.max(0.5, mx * -bz + mz * bx);
  v[1] = mx * k; v[2] = mz * k;
}

/** @param {Float64Array} F @returns {Float64Array} */
export function foldRibbon(F) {
  const n = F[0], f = F[2], v = [0, 0, 0], own = [], rows = [], w = f & JOINTS ? 10 : 6;
  for (let i = 0, o = HEAD; i < n; i++, o += 5) {
    vertex(F, n, i, v);
    if (!Object.is(v[0], F[o + 2]) || !Object.is(v[1], F[o + 3]) || !Object.is(v[2], F[o + 4])) own.push(i, F[o + 2], F[o + 3], F[o + 4]);
  }
  const H = HEAD + 5 * n, E = H + (f & HEIGHTS ? n : 0) + (f & ZONE ? n : 0), R = E + (f & EDGES ? w * (n - 1) : 0);
  for (let o = E, i = 0; o < R; o += w, i++) if (!i || F.subarray(o, o + w).some((q, k) => !Object.is(q, F[o + k - w]))) rows.push(i, ...F.subarray(o, o + w));
  const P = new Float64Array(HEAD + 2 * n + 1 + own.length + (E - H) + (f & EDGES ? 1 + rows.length : 0) + F.length - R);
  P.set(F.subarray(0, HEAD));
  let o = HEAD;
  for (let i = 0; i < n; i++) { P[o++] = F[HEAD + 5 * i]; P[o++] = F[HEAD + 5 * i + 1]; }
  P[o++] = own.length / 4; P.set(own, o); o += own.length;
  P.set(F.subarray(H, E), o); o += E - H;
  if (f & EDGES) { P[o++] = rows.length / (w + 1); P.set(rows, o); o += rows.length; }
  P.set(F.subarray(R), o);
  return P;
}

/** @param {Float64Array} P  foldRibbon's @returns {Float64Array} */
export function unfoldRibbon(P) {
  const n = P[0], f = P[2], v = [0, 0, 0], w = f & JOINTS ? 10 : 6, marks = (f & HEIGHTS ? n : 0) + (f & ZONE ? n : 0);
  const V = HEAD + 2 * n, at = V + 1 + 4 * P[V] + marks, r = f & EDGES ? P[at] : 0, rest = at + (f & EDGES ? 1 + (w + 1) * r : 0);
  const E = HEAD + 5 * n + marks, R = E + (f & EDGES ? w * (n - 1) : 0), F = new Float64Array(R + P.length - rest);
  F.set(P.subarray(0, HEAD));
  for (let i = 0; i < n; i++) { F[HEAD + 5 * i] = P[HEAD + 2 * i]; F[HEAD + 5 * i + 1] = P[HEAD + 2 * i + 1]; }
  for (let i = 0, k = V + 1, o = HEAD + 2; i < n; i++, o += 5) {
    if (k < V + 1 + 4 * P[V] && P[k] === i) { F[o] = P[k + 1]; F[o + 1] = P[k + 2]; F[o + 2] = P[k + 3]; k += 4; continue; }
    vertex(F, n, i, v); F[o] = v[0]; F[o + 1] = v[1]; F[o + 2] = v[2];
  }
  F.set(P.subarray(at - marks, at), HEAD + 5 * n);
  for (let k = 0, i = 0; k < r; k++) for (const o = at + 1 + (w + 1) * k, end = k + 1 < r ? P[o + w + 1] : n - 1; i < end; i++) F.set(P.subarray(o + 1, o + 1 + w), E + w * i);
  F.set(P.subarray(rest), R);
  return F;
}
