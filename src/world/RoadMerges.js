// Freeway merges, exits and lanes that start and end (US dimensions), as a pre-pass over RoadNetwork's parsed roads.
// OSM ends a ramp (motorway_link / trunk_link) on a vertex of the main carriageway's centre line, so the ramp ribbon
// used to overlap the main road and the node became a junction box. shapeMerges(roads) instead:
//   - ramp ends: the last DG m (at most RESHAPE_MAX) of the ramp are bent so it lands parallel alongside the main
//     road (its inner edge on the main road's edge) at the node's arc position: the nose. Between the two ribbons
//     a painted gore (chevrons) runs from the nose to where they are GORE_W m apart.
//   - the main road gets an extra lane beside it: an on-ramp's acceleration lane (MERGE_AUX m, then a MERGE_TAPER m
//     taper into the main road), an exit's deceleration lane (EXIT_TAPER m taper out, then EXIT_AUX m). When OSM
//     already adds the ramp's lanes to the next way (lanes 3 -> 4 at an on-ramp), the ramp's lane carries on as a
//     through lane instead. A same-side on-ramp followed closely by an exit shares one auxiliary lane (a weave).
//   - consecutive ways of one oneway motorway / trunk / link with different lane counts: the lane is added or
//     dropped on the right over LANE_TAPER m; the wider way's lane frame drifts back onto its centre line over DRIFT m.
//   - (option joints, a city with freeway cuttings) no edge steps where one way ends and the next begins: a lane's
//     frame shift and taper stay on the ways that have the lane, and what is left between the two ways (shoulders of
//     another width, a lane frame beside the other's) is eased over JOINT m for every metre (3b).
// Every change is a profile on a road: per arc position s, [f, eL, eR] = the lane frame's shift to the right of the
// centre line, and the carriageway's extra width beyond the frame on the left / right (negative: a lane narrowing
// away), then how much of that extra width is the shoulders' (sL, sR: the edge lines keep their place by the lanes). Breakpoints are vertices of R.pts, so a profile is exact per segment (profileAt's bias picks the side of a
// jump). Also set on the roads: R.prof (contributions), R.gores (ramp: gore strips; a point's e: the main road's edge there, joints only), R.open (barrier gaps:
// [{ side, s0, s1 }], side +1 right / -1 left), R.joined ([start, end]: the end meets a main road, no deck end
// cap), R.whiteEdge ([[s0, s1]]: the ramp's left edge line is white along a gore), R.tail / R.head (the ramp's
// traffic path along the extra lane, then MERGE_GAP m on to a vertex of the main road: TrafficSim joins them there
// and its connector is the move across). Returns { alias: Map(key -> key) (deck graph: ramp vertices pinned to main
// road vertices), tnodes (main road vertices traffic must not shift), merges, exits, laneChanges, skipped }. Only roads without a sidewalk take part (motorways, links, trunk roads on decks).
import { clamp, smoothstep } from './geom.js';

export const MERGE_AUX = 180, MERGE_TAPER = 90, EXIT_AUX = 120, EXIT_TAPER = 75; // m: acceleration / deceleration lanes
export const LANE_TAPER = 90, DRIFT = 250;  // m: lane added / dropped, lane frame back on the centre line
const JOINT = 18, JOINT_MIN = 0.1;          // m of taper for each metre the edges of two ways differ by; a smaller step stays
export const GORE_W = 4.5;                  // m: the painted gore ends where the two ribbons are this far apart
const MERGE_GAP = 20, SHIFT = 40, WEAVE = 450, RESHAPE_MIN = 30, RESHAPE_MAX = 250, STEP = 5, MAX_ANGLE = 0.7, CHAIN = 700;
const key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const FREEWAY = /^(motorway|trunk)$/;

/**
 * [f, eL, eR, sL, sR] of road R at arc position s; bias +1: the value just after s, -1: just before (a jump at a vertex). The
 * ends are compared within a micrometre: a contribution that ends on a vertex must not flip with the world's offset.
 */
export function profileAt(R, s, bias = 1) {
  let fR = 0, fL = 0, eL = 0, eR = 0, sL = 0, sR = 0, f = 0;
  for (const c of R.prof || []) {
    const x = s + c.off + bias * 1e-6;
    if (x < c.c0 || (x >= c.c1 && !(c.hold && x < c.c1 + 1e-3))) continue;
    const t = Math.min(1, (x - c.c0) / (c.c1 - c.c0)), v = c.v0 + (c.v1 - c.v0) * (c.smooth ? smoothstep(0, 1, t) : t);
    if (c.j) { f += v * c.j[0]; sL += v * c.j[3]; sR += v * c.j[4]; eL += v * (c.j[1] + c.j[3]); eR += v * (c.j[2] + c.j[4]); } // (a joint: 3b)
    else if (c.f) { if (c.side > 0) fR = Math.max(fR, v); else fL = Math.max(fL, v); }
    else if (c.side > 0) eR += v; else eL += v;
  }
  return [fR - fL + f, eL, eR, sL, sR];
}

/** Contiguous runs of usable through lanes on a one-way motorway. The
 * frame keeps its full width through a taper, even where some of its
 * lane centres would be on the shoulder. Exclude those lanes until a
 * vehicle fits between the edge lines at both ends of the segment.
 * Positive extra width belongs to the ramp, never the through traffic.
 * ramps: a ramp's lanes too. */
export function throughLanes(R, s, ramps = false) {
  const { lanes, laneW, base, oneway, link } = R.st;
  if (base !== 'motorway' || !oneway || (link && !ramps) || lanes < 2 || !R.prof?.some(c => (c.j ? Math.min(c.v0 * c.j[1], c.v1 * c.j[1], c.v0 * c.j[2], c.v1 * c.j[2]) < 0 : !c.f && (c.v0 < 0 || c.v1 < 0)))) return null;
  const runs = [], margin = Math.max(0, laneW / 2 - 1.2);
  const closed = (a, b) => Math.max(0, Math.ceil((-Math.min(a, b) - margin) / laneW));
  for (let i = 0; i + 1 < s.length; i++) {
    const a = profileAt(R, s[i], 1), b = profileAt(R, s[i + 1], -1);
    const left = Math.min(lanes - 1, closed(a[1] - a[3], b[1] - b[3])); // (a narrower shoulder closes no lane)
    const right = Math.min(lanes - left - 1, closed(a[2] - a[4], b[2] - b[4]));
    const last = runs.at(-1);
    if (last && left === last.left && right === last.right) last.end = i + 1;
    else runs.push({ start: i, end: i + 1, left, right });
  }
  return runs.some(r => r.left || r.right) ? runs : null;
}

function arc(P) { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return s; }
/** [x, z, dx, dz] at arc length s of polyline P (S - c0: its points' arc lengths, ascending). */
function at(P, S, s, c0 = 0) {
  let i = 0;
  for (let hi = P.length - 2; i < hi;) { const m = (i + hi) >> 1; if (S[m + 1] - c0 < s) i = m + 1; else hi = m; }
  const a = S[i] - c0, L = S[i + 1] - c0 - a || 1e-9, t = clamp((s - a) / L, 0, 1);
  const dx = (P[i + 1][0] - P[i][0]) / L, dz = (P[i + 1][1] - P[i][1]) / L;
  return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t, dx, dz];
}

// the length of a chain's own line up to each of its points, of the chain asked last (project is asked many times in a row)
let ALONG = new Float64Array(256), of = null, last = 0; // (last: the segment its last point was nearest to)
function lengths(chain) {
  if (of === chain) return ALONG;
  const P = chain.P; of = chain; last = 0;
  if (ALONG.length < P.length) ALONG = new Float64Array(2 * P.length);
  for (let i = 1; i < P.length; i++) ALONG[i] = ALONG[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  return ALONG;
}

let T = 0;
/** How far (x, z) is from segment i of a chain's line P (C: its points' places on the chain); T: the nearest point's place on the segment. */
function span(P, C, i, x, z) {
  const a = P[i], b = P[i + 1], L = C[i + 1] - C[i], dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  T = clamp((x - a[0]) * dx + (z - a[1]) * dz, 0, L);
  return Math.hypot(x - (a[0] + dx * T), z - (a[1] + dz * T));
}

/**
 * Main carriageway through a node: pieces walked up- and downstream (same class, the best-aligned continuation) for
 * CHAIN m each way, with chain position c = 0 at the node. seg: { R, off } (piece s = c - off).
 */
class Chain {
  constructor(R0, s0, cont) {
    this.segs = [{ R: R0, off: -s0 }];
    for (const dir of [1, -1]) {
      let R = R0, c = dir > 0 ? R0.S[R0.S.length - 1] - s0 : -s0;
      while (Math.abs(c) < CHAIN) {
        const n = cont(R, dir); if (!n || this.segs.some((g) => g.R === n)) break;
        const L = n.S[n.S.length - 1];
        if (dir > 0) { this.segs.push({ R: n, off: c }); c += L; } else { c -= L; this.segs.unshift({ R: n, off: c }); }
        R = n;
      }
    }
    // polyline in chain coordinates (for projections) and the vertex key -> c map
    this.P = []; this.C = []; this.keys = new Map();
    for (const g of this.segs) g.R.pts.forEach((p, i) => {
      const c = g.R.S[i] + g.off;
      this.keys.set(key(p), c);
      if (this.C.length && c <= this.C[this.C.length - 1] + 1e-6) return;
      this.P.push(p); this.C.push(c);
    });
    this.c0 = this.C[0]; this.c1 = this.C[this.C.length - 1];
  }
  /** [x, z, dx, dz] at chain position c. */
  at(c) { return at(this.P, this.C, c - this.c0, this.c0); }
  /** Piece and its s at chain position c (bias: which piece at a shared end). */
  piece(c, bias = 1) {
    for (const g of this.segs) { const s = c - g.off, L = g.R.S[g.R.S.length - 1]; if (bias > 0 ? s >= -1e-6 && s < L - 1e-6 : s > 1e-6 && s <= L + 1e-6) return { R: g.R, s: clamp(s, 0, L) }; }
    return null;
  }
  /** Nearest point: { c, u } (u: signed lateral offset, + right). */
  project(x, z) {
    const { P, C } = this, A = lengths(this), n = P.length - 1;
    let best = -1, t = 0, least = Infinity;
    const most = n > 0 ? span(P, C, last < n ? last : 0, x, z) : 0; // (no nearer than this it is: where the last point asked lay is a good guess)
    for (let i = 0, past = -Infinity; i < n; i++) {
      if (A[i + 1] < past) continue; // (from the last point measured the line cannot have come nearer than that yet)
      const d = span(P, C, i, x, z);
      if (d < least) { best = i; t = T; least = d; }
      const l = A[i + 1] - A[i];
      past = A[i] + Math.min(T, l) * Math.min(1, l / (C[i + 1] - C[i])) + d - Math.min(least, most) - 1e-3;
    }
    if (best < 0) return { c: 0, u: Infinity };
    last = best;
    const a = P[best], b = P[best + 1], L = C[best + 1] - C[best], dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, px = a[0] + dx * t, pz = a[1] + dz * t;
    return { c: C[best] + t, u: ((x - px) * -dz + (z - pz) * dx) >= 0 ? least : -least };
  }
  /** Point at chain position c, offset u to the right. */
  off(c, u) { const [x, z, dx, dz] = this.at(c); return [x - dz * u, z + dx * u]; }
}

/** @param {object[]} roads @param {{ joints?: boolean }} [o] joints: no edge steps where two ways of a freeway meet (3b) */
export function shapeMerges(roads, { joints = false } = {}) {
  const out = { alias: new Map(), merges: 0, exits: 0, laneChanges: 0, skipped: 0 };
  const lanesRoad = (R) => !R.st.minor && !R.filler && R.st.oneway && !R.st.sidewalk && FREEWAY.test(R.st.base);
  const mains = roads.filter((R) => lanesRoad(R) && !R.st.link), ramps = roads.filter((R) => lanesRoad(R) && R.st.link);
  for (const R of roads) R.S = arc(R.pts);
  const starts = new Map(), ends = new Map(), mids = new Map();
  for (const R of mains.concat(ramps)) {
    const add = (m, k) => { let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(R); };
    add(starts, key(R.pts[0])); add(ends, key(R.pts[R.pts.length - 1]));
    R.pts.forEach((p, i) => { if (!R.st.link) add(mids, key(p)); });
  }
  const dirAt = (R, end) => { const P = R.pts, n = P.length, a = end ? P[n - 2] : P[0], b = end ? P[n - 1] : P[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // the continuation of a piece (same class, oneway, best aligned) at its end (dir +1) / start (dir -1)
  const cont = (R, dir) => {
    const d = dirAt(R, dir > 0 ? 1 : 0);
    let best = null, bd = 0.3;
    for (const Q of (dir > 0 ? starts : ends).get(key(dir > 0 ? R.pts[R.pts.length - 1] : R.pts[0])) || []) {
      if (Q === R || Q.st.link !== R.st.link || Q.st.base !== R.st.base) continue;
      const q = dirAt(Q, dir > 0 ? 0 : 1), dot = d[0] * q[0] + d[1] * q[1];
      if (dot > bd) { bd = dot; best = Q; }
    }
    return best;
  };
  const need = new Map(); // road -> arc positions that must be vertices
  const needAt = (R, s) => { if (s > 0.3 && s < R.S[R.S.length - 1] - 0.3) { let l = need.get(R); if (!l) need.set(R, (l = [])); l.push(s); } };
  const contribute = (chain, { only, ...c }) => { // a profile contribution in chain coordinates, given to every piece it touches (of `only`)
    if (c.c1 - c.c0 < 0.5) return;
    for (const g of chain.segs) {
      const L = g.R.S[g.R.S.length - 1];
      if (c.c1 <= g.off + 1e-6 || c.c0 >= g.off + L - 1e-6) continue;
      if (only && !only.has(g.R)) continue;
      (g.R.prof || (g.R.prof = [])).push({ ...c, off: g.off });
      needAt(g.R, c.c0 - g.off); needAt(g.R, c.c1 - g.off);
      if (c.smooth) for (let x = Math.max(c.c0, g.off) + 15; x < Math.min(c.c1, g.off + L); x += 15) needAt(g.R, x - g.off);
    }
  };

  /**
   * joints: the ways from a chain's node on (dir) that have `lanes` lanes or more: where an added lane's frame and taper
   * go. Past them its lane is gone, and they would push a narrower way aside. -> { only, len } ({}: everywhere)
   */
  const laneRun = (chain, dir, lanes) => {
    if (!joints) return {};
    const only = new Set(), segs = dir > 0 ? chain.segs.filter((g) => g.off > -1e-6) : chain.segs.filter((g) => g.off < -1e-6).reverse();
    let len = 0;
    for (const g of segs) { if (g.R.st.lanes < lanes) break; only.add(g.R); len += g.R.S[g.R.S.length - 1]; }
    return { only, len };
  };

  /**
   * A way with more lanes than the next: [its frame's shift that puts the lanes they share in line, the width of those it
   * adds on `side`]. Without joints (and where two ramps part or meet: neither's lanes end there) both are of the whole
   * carriageway, shoulders and all.
   */
  const parted = (A, B) => { // the node two ramps share is a third one's too
    if (!A.st.link || !B.st.link) return false;
    const n = [A, B].flatMap((R) => [R.pts[0], R.pts[R.pts.length - 1]].map(key)), k = n[1] === n[2] ? n[1] : n[0];
    return (starts.get(k) || []).concat(ends.get(k) || []).filter((R) => R.st.link).length > 2;
  };
  const widening = (wide, narrow, side) => {
    const A = wide.st, B = narrow.st, o = side > 0 ? 0 : 1, d = A.hw - B.hw;
    return joints && !parted(wide, narrow) ? [d - A.sh[o] + B.sh[o], A.lanes * A.laneW - B.lanes * B.laneW] : [d, 2 * d];
  };

  // ---- 1. events: a ramp end on a vertex of a main road it meets at a shallow angle
  const events = [];
  for (const Rr of ramps) for (const end of [0, 1]) {
    const k = key(end ? Rr.pts[Rr.pts.length - 1] : Rr.pts[0]);
    const M = (mids.get(k) || []).filter((Q) => !Q.st.link);
    if (!M.length) continue;
    // the main piece through the node: the one leaving it (or ending at it)
    let R0 = null, s0 = 0;
    for (const Q of M) {
      const i = Q.pts.findIndex((p) => key(p) === k);
      if (!R0 || i < Q.pts.length - 1) { R0 = Q; s0 = Q.S[i]; }
      if (i < Q.pts.length - 1) break;
    }
    const chain = new Chain(R0, s0, cont);
    const [, , mx, mz] = chain.at(0), rd = dirAt(Rr, end);
    if (Math.acos(clamp(mx * rd[0] + mz * rd[1], -1, 1)) > MAX_ANGLE) { out.skipped++; continue; }
    const probe = at(Rr.pts, Rr.S, end ? Rr.S[Rr.S.length - 1] - 25 : 25);
    const side = chain.project(probe[0], probe[1]).u >= 0 ? 1 : -1;
    events.push({ Rr, end, k, chain, side, merge: !!end });
  }
  const eventAt = new Map(events.map((e) => [e.k, e]));
  /** Whether the main road has more lanes past the ramp than beside it: the ramp's go on as its own. */
  const carriesOn = (E) => { const up = E.chain.piece(-0.01, -1), dn = E.chain.piece(0.01, 1), [near, far] = E.merge ? [up, dn] : [dn, up]; return !!near && !!far && far.R.st.lanes > near.R.st.lanes; };

  // ---- 2. per event: reshape the ramp, give the main road its extra lane, gore, traffic path
  for (const E of events) {
    const { Rr, chain, side, merge } = E, dir = merge ? 1 : -1; // dir: downstream along the chain from the node
    const up = chain.piece(-0.01, -1), dn = chain.piece(0.01, 1);
    if (!up || !dn) { out.skipped++; continue; }
    const near = merge ? up.R : dn.R, far = merge ? dn.R : up.R;            // the main road beside the ramp / beyond
    const hwR = Rr.st.hw, cS = near.st.hw + hwR;
    // distance to the next ramp node along the chain (downstream for a merge, upstream for an exit)
    let room = dir > 0 ? chain.c1 : -chain.c0, weave = null;
    for (const [k, c] of chain.keys) {
      const O = eventAt.get(k); if (!O || O === E || c * dir <= 1) continue;
      if (c * dir < room) { room = c * dir; weave = O.side === side && O.merge !== merge ? O : null; }
    }
    if (room > WEAVE) weave = null;
    // (a ramp whose lanes carry on as through lanes adds no lane to share: the other one gets its own)
    if (weave && joints && carriesOn(weave)) weave = null;
    room -= 5;
    // (a) reshape the ramp's last DG m
    const P = Rr.pts, S = Rr.S, L = S[S.length - 1];
    const rampAt = (x) => at(P, S, E.end ? L - x : x);
    let Dg = 0, last = null;
    for (let x = STEP; x <= Math.min(RESHAPE_MAX, L - 2); x += STEP) {
      const [px, pz] = rampAt(x), pr = chain.project(px, pz);
      last = { x, lat: pr.u * side };
      if (last.lat >= cS + GORE_W + 3) { Dg = Math.max(RESHAPE_MIN, x); break; }
    }
    if (!Dg && last && last.lat > cS + 1) Dg = last.x;
    if (!Dg || Dg > L - 1) { out.skipped++; continue; }
    const lat = (x) => { const [px, pz] = rampAt(x), pr = chain.project(px, pz); return { c: pr.c, L: cS + smoothstep(0, Dg, x) * Math.max(0, pr.u * side - cS) }; };
    // gore end: where the gap between the ribbons reaches GORE_W (bisection on the bent ramp)
    let xg = Dg;
    if (lat(Dg).L - cS > GORE_W) { let a = 0, b = Dg; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (lat(m).L - cS > GORE_W) b = m; else a = m; } xg = (a + b) / 2; }
    const xs = [xg]; // the 5 m samples, and the gore's end (no two closer than 2 m: TrafficSim snaps them together)
    for (let x = 0; x < Dg - 1; x += STEP) if (Math.abs(x - xg) > 2) xs.push(x);
    xs.sort((a, b) => a - b);
    const bent = xs.map((x) => { const q = lat(x); return { x, c: q.c, L: q.L, p: chain.off(q.c, side * q.L) }; });
    const keep = [];
    for (let i = 0; i < P.length; i++) { const x = E.end ? L - S[i] : S[i]; if (x > Dg - 0.5) keep.push(i); }
    const kept = keep.map((i) => P[i]), keptF = keep.map((i) => Rr.flags[i]);
    const newPts = bent.map((b) => b.p), newF = bent.map(() => 0);
    if (E.end) { Rr.pts = kept.concat(newPts.reverse()); Rr.flags = keptF.concat(newF); }
    else { Rr.pts = newPts.concat(kept); Rr.flags = newF.concat(keptF); }
    Rr.S = arc(Rr.pts);
    (Rr.joined || (Rr.joined = [false, false]))[E.end] = true;
    // (b) the main road's extra lane: an auxiliary lane, or the ramp's lanes carrying on as through lanes
    const W = (E.width = 2 * hwR), added = (far.st.lanes - near.st.lanes) > 0;
    const sg = (c0, c1, o) => (dir > 0 ? { c0, c1, ...o } : { c0: -c1, c1: -c0, ...o, v0: o.v1, v1: o.v0 });
    let aux = 0, taper = 0, run = 35; // paint: aux length, taper; traffic: run along the extra lane
    if (added) {
      const [d, ds] = widening(far, near, side), e0 = W - ds, { only } = laneRun(chain, dir, far.st.lanes);
      contribute(chain, sg(0, DRIFT, { side, f: true, smooth: true, v0: d, v1: 0, only }));
      if (Math.abs(e0) > 0.05) contribute(chain, sg(0, Math.min(LANE_TAPER, room), { side, v0: e0, v1: 0, only }));
      (out.tnodes || (out.tnodes = new Set())).add(E.k);
    } else if (!(weave && !merge)) { // the second event of a weave adds nothing: the first one's lane reaches it
      const wv = weave && merge;
      aux = wv ? room + 5 : Math.min(merge ? MERGE_AUX : EXIT_AUX, Math.max(20, room - (merge ? MERGE_TAPER : EXIT_TAPER)));
      taper = wv ? 0 : Math.min(merge ? MERGE_TAPER : EXIT_TAPER, Math.max(0, room - aux));
      contribute(chain, sg(0, aux, { side, v0: W, v1: W }));
      if (taper > 1) contribute(chain, sg(aux, aux + taper, { side, v0: W, v1: 0 }));
      run = wv ? room / 2 : aux + taper / 4; // traffic leaves / enters the lane where it is still near full width
    } else run = room / 2;
    // (c) gore: strips between the main road's edge and the bent ramp, and the barrier gaps beside it
    const gs = bent.filter((b) => b.x <= xg + 1e-6), cG = gs[gs.length - 1].c;
    (Rr.gores || (Rr.gores = [])).push({ side, merge, hw: near.st.hw, hwR, chain, pts: gs.map((b) => ({ x: b.x, c: b.c, L: b.L })) });
    const lo = Math.min(0, cG), hi = Math.max(0, cG);
    for (const b of gs) { const q = chain.piece(b.c, -dir); if (q) needAt(q.R, q.s); }
    for (const g of chain.segs) if (hi > g.off && lo < g.off + g.R.S[g.R.S.length - 1]) (g.R.open || (g.R.open = [])).push({ side, s0: lo - g.off, s1: hi - g.off });
    const Lr = Rr.S[Rr.S.length - 1], sG = Rr.S[E.end ? keep.length + xs.length - 1 - xs.indexOf(xg) : xs.indexOf(xg)]; // the gore's end on the bent ramp
    (Rr.open || (Rr.open = [])).push({ side: -side, s0: E.end ? sG : 0, s1: E.end ? Lr : sG });
    if (side > 0) (Rr.whiteEdge || (Rr.whiteEdge = [])).push(E.end ? [Lr - xg, Lr] : [0, xg]);
    // (d) traffic: along the extra lane, ending on a main road vertex MERGE_GAP further on. TrafficSim trims the
    // ramp's lane back at that acute node to where it still runs in the extra lane, so the move across into the outer
    // lane is its connector: ramp cars wait there for a gap (connector conflicts) instead of squeezing alongside.
    // past the nose the extra lane's middle is the main road's shoulder nearer (uA): drift there over SHIFT m
    const path = [], uA = cS - near.st.sh[1], u = (c) => cS + (uA - cS) * smoothstep(0, SHIFT, c);
    for (let c = 0; c < run; c += 10) path.push([c, u(c)]);
    path.push([run, u(run)]);
    const cEnd = run + (added ? 8 : MERGE_GAP);
    const node = chain.piece(dir * cEnd, dir);
    if (!node) { out.skipped++; continue; }
    needAt(node.R, node.s);
    E.traffic = { chain, side, path: path.map(([c, u]) => [dir * c, side * u]), node: dir * cEnd };
    E.main = near; E.gore = cG;
    if (merge) { Rr.tail = E.traffic; out.merges++; } else { Rr.head = E.traffic; out.exits++; }
  }

  // ---- 3. lane counts that change between consecutive pieces, away from ramps: added / dropped on the right
  for (const R of mains.concat(ramps)) {
    const Q = cont(R, 1);
    if (!Q || Q.st.lanes === R.st.lanes || eventAt.has(key(R.pts[R.pts.length - 1]))) continue;
    const addL = Q.st.lanes > R.st.lanes, wide = addL ? Q : R, narrow = addL ? R : Q, [d, ds] = widening(wide, narrow, 1);
    if ((!joints || parted(R, Q)) && d <= 0.05) continue;
    // (two ramps that meet in one, or part from it: its lanes open or close once, from the wider of the two)
    if (joints && parted(R, Q)) {
      const k = key(R.pts[R.pts.length - 1]), twins = ramps.filter((T) => T !== narrow && T !== wide && key(addL ? T.pts[T.pts.length - 1] : T.pts[0]) === k);
      if (twins.some((T) => T.st.lanes > narrow.st.lanes || (T.st.lanes === narrow.st.lanes && ramps.indexOf(T) < ramps.indexOf(narrow)))) continue;
    }
    const chain = new Chain(Q, 0, cont), { only, len } = laneRun(chain, addL ? 1 : -1, wide.st.lanes); // (a short run's two tapers keep its lane closed)
    const sg = addL ? (c0, c1, v0, v1) => ({ c0, c1, v0, v1 }) : (c0, c1, v0, v1) => ({ c0: -c1, c1: -c0, v0: v1, v1: v0 });
    contribute(chain, { ...sg(0, DRIFT, d, 0), side: 1, f: true, smooth: true, only });
    contribute(chain, { ...sg(0, joints ? Math.min(LANE_TAPER * (parted(R, Q) ? 1 : wide.st.lanes - narrow.st.lanes), len) : LANE_TAPER, -ds, 0), side: 1, only });
    needAt(wide, addL ? 6 : wide.S[wide.S.length - 1] - 6);
    (out.tnodes || (out.tnodes = new Set())).add(key(R.pts[R.pts.length - 1]));
    out.laneChanges++;
  }

  // ---- 3b. (joints) what is left between the end of one way and the start of the next. The lane lines go on, counted
  // from the left (a lane is added or dropped on the right: the map does not say which side) unless they already meet
  // counted from the right (a ramp's lane carried on on the left); the edge lines and the shoulders run on from it. The
  // difference is eased away over JOINT m a metre on the way that is wider there, if it has the room, else on the other
  // or on both: to its other end, on past it over ways of the same section, and no further than a ramp's nose, which
  // lies beside the way's own width. A ramp that begins or ends at the joint fills its part of the step (E.width).
  if (joints) {
    const beside = new Map(), noses = new Map(), put = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
    for (const E of events) if (E.width) {
      put(beside, E.k, E); // (the ramp lies beside the way before a merge, after an exit)
      const q = E.chain.piece(0, E.merge ? -1 : 1); put(noses, q.R, q.s);
    }
    const lines = (R, end) => { // [the lanes' left edge, their right edge, eL, eR without the shoulders] from the centre line
      const { hw, sh, lanes, laneW } = R.st, [f, eL, eR, sL, sR] = profileAt(R, end ? R.S[R.S.length - 1] : 0, end ? -1 : 1), l = f - hw + sh[0];
      return [l, l + lanes * laneW, eL - sL, eR - sR];
    };
    const go = (R, dir) => { // the way in line with R: of its own kind, else a freeway going on as a ramp or a ramp as a freeway
      const n = cont(R, dir); if (n || R.joined?.[dir > 0 ? 1 : 0]) return n;
      const [d, k] = [dirAt(R, dir > 0 ? 1 : 0), key(dir > 0 ? R.pts[R.pts.length - 1] : R.pts[0])], L = ((dir > 0 ? starts : ends).get(k) || []).filter((Q) => Q !== R && Q.st.base === R.st.base && !Q.joined?.[dir > 0 ? 0 : 1]);
      if (L.length !== 1 || cont(L[0], -dir)) return null;
      const q = dirAt(L[0], dir > 0 ? 0 : 1); return d[0] * q[0] + d[1] * q[1] > 0.7 ? L[0] : null;
    };
    const same = (A, B) => A.st.hw === B.st.hw && A.st.lanes === B.st.lanes && A.st.sh[0] === B.st.sh[0];
    const run = (R, end, need) => { // from this end of R: { len: m it has (no more than need), parts: [way, m before it] }
      const parts = [];
      for (let len = 0; ;) {
        const L = R.S[R.S.length - 1], r = (noses.get(R) || []).reduce((m, q) => Math.min(m, end ? L - q : q), L);
        parts.push([R, len]); len += r;
        const n = len < need && r > L - 1e-6 && go(R, end ? -1 : 1);
        if (!n || go(n, end ? 1 : -1) !== R || !same(R, n)) return { len: Math.min(len, need), parts };
        R = n;
      }
    };
    const eased = [];
    for (const A of mains.concat(ramps)) {
      const B = go(A, 1);
      if (!B || go(B, -1) !== A || parted(A, B)) continue; // (a fork: the ways beside it are not one road's)
      const a = lines(A, 1), b = lines(B, 0), n = key(B.pts[0]), w = [0, 0];
      for (const E of beside.get(n) || []) w[E.side > 0 ? 1 : 0] += E.merge ? E.width : -E.width;
      const f = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) - 2 ? b[1] - a[1] : b[0] - a[0]; // the lane frame's jump
      const eL = a[0] - b[0] + f + b[2] - a[2] - w[0], eR = b[1] - f - a[1] + b[3] - a[3] - w[1], sL = B.st.sh[0] - A.st.sh[0], sR = B.st.sh[1] - A.st.sh[1];
      const most = Math.max(...[f, eL, eR, sL, sR, eL + sL - f, eR + sR + f].map(Math.abs));
      if (most < JOINT_MIN) continue;
      const need = Math.max(20, JOINT * most), rA = run(A, 1, need), rB = run(B, 0, need), wideB = eL + sL + eR + sR > 0;
      if (Math.max(rA.len, rB.len) < 2) continue;
      const rw = wideB ? rB.len : rA.len, rn = wideB ? rA.len : rB.len, share = rw >= 0.6 * need || rw >= rn ? 1 : rn >= need && rw < 0.3 * need ? 0 : rw / (rw + rn); // the wider way's
      const part = wideB ? share : 1 - share, j = [f, eL, eR, sL, sR];
      if (part > 0) eased.push([rB, 0, -part, j]);
      if (part < 1) eased.push([rA, 1, 1 - part, j]);
      out.joints = (out.joints || 0) + 1;
      if (Math.abs(f) > 0.05) (out.tnodes || (out.tnodes = new Set())).add(n);
    }
    for (const [{ len, parts }, end, v, j] of eased) for (const [R, d] of parts) {
      const off = end ? -d - R.S[R.S.length - 1] : d, k = Math.max(3, Math.ceil(len / 15));
      (R.prof || (R.prof = [])).push({ ...(end ? { c0: -len, c1: 0, v0: 0, v1: v } : { c0: 0, c1: len, v0: v, v1: 0 }), off, smooth: true, j });
      for (let i = 0; i <= k; i++) needAt(R, (end ? -len : 0) + (len * i) / k - off);
    }
  }

  // (what ends at its way's end holds there: read at the end itself, not past it on the way going on)
  if (joints) for (const R of roads) for (const c of R.prof || []) if (Math.abs(c.c1 - c.off - R.S[R.S.length - 1]) < 1e-3) c.hold = true;

  // ---- 4. insert the vertices, then resolve the chain-relative data into points
  for (const [R, ss] of need) {
    // no new vertex within 1.7 m of another (TrafficSim snaps vertices of one road within 1.6 m into a node)
    const add = [];
    for (const s of ss.slice().sort((a, b) => a - b)) if (!add.length || s - add[add.length - 1] > 1.7) add.push(s);
    const P = [R.pts[0]], F = [R.flags[0]];
    let k = 0;
    for (let i = 0; i + 1 < R.pts.length; i++) {
      while (k < add.length && add[k] < R.S[i + 1]) {
        if (add[k] > R.S[i] + 1.7 && add[k] < R.S[i + 1] - 1.7) { const t = (add[k] - R.S[i]) / (R.S[i + 1] - R.S[i]); P.push([R.pts[i][0] + (R.pts[i + 1][0] - R.pts[i][0]) * t, R.pts[i][1] + (R.pts[i + 1][1] - R.pts[i][1]) * t]); F.push(0); }
        k++;
      }
      P.push(R.pts[i + 1]); F.push(R.flags[i + 1]);
    }
    R.pts = P; R.flags = F; R.S = arc(P);
  }
  for (const E of events) {
    if (!E.traffic) continue;
    const T = E.traffic, n = T.chain.piece(T.node, T.node > 0 ? 1 : -1);
    const pts = T.path.map(([c, u]) => { const q = T.chain.piece(c, c >= 0 ? 1 : -1) || n; return { p: T.chain.off(c, u), R: q.R, s: q.s }; });
    const np = { p: at(n.R.pts, n.R.S, n.s).slice(0, 2), R: n.R, s: n.s };
    if (E.merge) E.Rr.tail = pts.slice(1).concat([np]); else E.Rr.head = [np].concat(pts.slice(1).reverse());
    // deck heights: the bent ramp's gore vertices share the main road's height (alias in the bridge graph)
    for (const G of E.Rr.gores) {
      if (G.chain !== T.chain) continue;
      G.pts = G.pts.map((g) => ({ ...g, main: T.chain.piece(g.c, E.merge ? -1 : 1) }));
      if (joints) for (const g of G.pts) if (g.main) { // (its side along the main road runs on that road's edge, wherever that lies)
        const [f, eL, eR] = profileAt(g.main.R, g.main.s, E.merge ? -1 : 1);
        g.e = Math.min(g.main.R.st.hw + (G.side > 0 ? f + eR : eL - f), Math.max(G.hw, g.L - G.hwR));
      }
      for (const g of G.pts) {
        const rp = T.chain.off(g.c, G.side * g.L), mp = g.main && at(g.main.R.pts, g.main.R.S, g.main.s);
        if (mp) out.alias.set(key(rp), key(mp));
      }
    }
  }
  out.tnodes = out.tnodes || new Set(); of = null;
  for (const R of roads) delete R.S;
  return out;
}
