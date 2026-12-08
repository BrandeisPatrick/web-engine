// Piers under the street decks over a cutting (docs/WORLD_STANDARD.md rule 2.6b; Atlanta). A street crossing a lowered
// freeway spans the cutting from wall to wall on girders; where the floor under it has ground no car uses, a pier line
// stands there: first the median between a freeway's opposite carriageways (on the line of its barrier), then an island
// between carriageways running the same way (main lanes and a ramp or collector) wherever a span is still longer than
// PIER.span. Never in a lane, on a shoulder or on a ramp: the line and its crash wall keep PIER.margin off every paved
// edge under the deck. A pier line runs along the ground it stands on (the median's line), so a skewed crossing gets a
// longer cap; under a crossing flatter than PIER.skew there is none.
//
//   const P = cutPiers(net, cut);   // after net.build() (the cutting's floor and the decks exist)
//   P.piers: [{ a, b, y, floor, cols, wall, kind, deck }]  a, b: the cap's ends [x, z] (it runs a -> b along the ground's
//            line); y: the cap's top (the girders' bottoms, deck surface - BRIDGE.depth.other); floor: the ground's height;
//            cols: [[x, z]] the columns' centres; wall: the base's height (a crash wall, or a low plinth well clear of
//            any paving); kind: 'median' | 'island'; deck: the road
//   P.spans: [{ deck, name, spans: [m], long }]  each deck's spans along its centre line from wall to wall, the piers
//            between; long: its longest span is over PIER.span with no ground for a pier under it
//   P.boxes: colliders [minX, minY, maxX, maxY, minZ, maxZ]: each column, the crash wall as squares along its line (each
//            inside the wall, so none stands proud of its faces)
import { isFreeway } from './Cutting.js';
import { BRIDGE, PIER } from './standard.js';

const STEP = 0.25; // sampling along a deck and a pier line (m)

/** The piers of every street deck over cut (a CutSurface) of net (RoadNetwork). */
export function cutPiers(net, cut) {
  const D = BRIDGE.depth.other, { col, cap, wall, margin, span: SPAN, skew, gap } = PIER;
  const piers = [], spans = [], boxes = [];
  // what a car drives on under a deck at height y: [{ sg, lat }] of the carriageways within pad of their paving
  const under = (x, z, y, pad) => {
    const hit = [];
    const f = (sg, t, lat) => { if (Math.abs(lat) <= sg.hw + pad && sg.ha + (sg.hb - sg.ha) * t < y - 2.5) hit.push({ sg, lat }); };
    net.segHash.forEachNear(x, z, pad + 1, f); net.deckHash.forEachNear(x, z, pad + 1, f);
    return hit;
  };
  const free = (x, z, y, pad) => cut.inside(x, z) && !under(x, z, y, pad).length;
  for (const R of net.roads) {
    if (!R.bridge || isFreeway(R.src) || !R.hs || !R.hg) continue;
    const P = R.dpts || R.pts, hw = R.st.hw;
    // its runs over the cutting at ground height (as Cutting.js cutMeshes' decks)
    const over = (i) => { const mx = (P[i][0] + P[i + 1][0]) / 2, mz = (P[i][1] + P[i + 1][1]) / 2; return cut.inside(mx, mz) && Math.min(R.hs[i], R.hs[i + 1]) - cut.floorAt(mx, mz) >= 2 && R.hs[i] - R.hg[i] < 0.25 && R.hs[i + 1] - R.hg[i + 1] < 0.25; };
    for (let i = 0; i + 1 < P.length;) {
      if (!over(i)) { i++; continue; }
      let j = i; while (j + 1 < P.length - 1 && over(j + 1)) j++;
      const pts = P.slice(i, j + 2), hs = R.hs.slice(i, j + 2);
      i = j + 1;
      // the chain sampled every STEP m, a little past both ends: [x, z, y, tx, tz, state] (state: 0 outside the
      // cutting, 1 over a carriageway, 2 over free ground)
      const S = [];
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / STEP)), tx = (b[0] - a[0]) / (l || 1), tz = (b[1] - a[1]) / (l || 1);
        for (let q = k ? 1 : 0; q <= n; q++) { const t = q / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = hs[k] + (hs[k + 1] - hs[k]) * t; S.push([x, z, y, tx, tz, !cut.inside(x, z) ? 0 : under(x, z, y, margin).length ? 1 : 2]); }
      }
      const ds = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
      const arc = [0]; for (let k = 1; k < S.length; k++) arc.push(arc[k - 1] + ds(S[k - 1], S[k]));
      const ins = S.map((s, k) => k).filter((k) => S[k][5]);
      if (!ins.length) continue;
      const s0 = arc[ins[0]], s1 = arc[ins[ins.length - 1]]; // the abutments (the walls' faces) along the centre line
      // candidate ground: runs of free samples with a carriageway on both sides
      const cands = [];
      for (let k = 0; k < S.length;) {
        if (S[k][5] !== 2) { k++; continue; }
        let e = k; while (e + 1 < S.length && S[e + 1][5] === 2) e++;
        if (k > 0 && e + 1 < S.length && S[k - 1][5] === 1 && S[e + 1][5] === 1) {
          const m = S[(k + e) >> 1], L = under(S[k - 1][0], S[k - 1][1], m[2], margin), Rr = under(S[e + 1][0], S[e + 1][1], m[2], margin);
          const dir = (h) => { const sg = h.sg, l = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1; return [(sg.bx - sg.ax) / l, (sg.bz - sg.az) / l, sg.road]; };
          const dl = L.map(dir), dr = Rr.map(dir), main = (d) => d.length && d.every(([, , r]) => !r.st.link);
          const opp = dl.some((p) => dr.some((q) => p[0] * q[0] + p[1] * q[1] < -0.7));
          // the ground's line: the carriageways' directions either side, one way round
          let ux = 0, uz = 0;
          for (const [x, z] of [...dl, ...dr]) { const sg = ux * x + uz * z < 0 || (!ux && !uz && x * m[4] - z * m[3] < 0) ? -1 : 1; ux += x * sg; uz += z * sg; }
          const ul = Math.hypot(ux, uz) || 1;
          cands.push({ k, e, s: (arc[k] + arc[e]) / 2, w: arc[e] - arc[k], m, u: [ux / ul, uz / ul], kind: opp && main(dl) && main(dr) ? 'median' : 'island', barrier: opp && arc[e] - arc[k] + 2 * margin <= gap });
        }
        k = e + 1;
      }
      // a pier line on a candidate: its cap out to both fascias' backs along the ground's line, clear of every paving
      // under it (the clear height), its base (columns and crash wall) PIER.margin clear of it; the outer columns
      // pulled in where the ground narrows toward an end (null where even two close together do not fit)
      const site = (c) => {
        const [x, z, y, tx, tz] = c.m, [ux, uz] = c.u, sin = Math.abs(tx * uz - tz * ux);
        if (sin < Math.sin(skew)) return null;
        const h = (hw + 0.1) / sin, half = wall[0] / 2 + margin, floor = cut.floorAt(x, z), nx = -uz, nz = ux;
        if (y - D - cap[1] - floor < 3) return null;
        const clear = (t0, t1, o, pad) => { for (let t = t0; t <= t1 + 1e-6; t += STEP) { const px = x + ux * t + nx * o, pz = z + uz * t + nz * o; if (!free(px, pz, y, pad) || Math.abs(cut.floorAt(px, pz) - floor) > 0.3) return false; } return true; };
        if (![-cap[0] / 2, 0, cap[0] / 2].every((o) => clear(-h, h, o, 0))) return null;
        let e = Math.min(h - 0.6, Math.max(h - 1.2, 1.5)); // the outer columns e from the middle
        while (e >= 1 && ![-wall[0] / 2, 0, wall[0] / 2].every((o) => clear(-e - PIER.wallOver, e + PIER.wallOver, o, margin))) e -= 0.5;
        if (e < 1) return null;
        let near = Infinity;
        for (let t = -e; t <= e; t += 1) for (const q of under(x + ux * t, z + uz * t, y, 3)) near = Math.min(near, Math.abs(q.lat) - q.sg.hw);
        const n = 2 * e < 7 ? 2 : 2 * e < 13 ? 3 : 4;
        const cols = Array.from({ length: n }, (_, q) => { const t = -e + (2 * e * q) / (n - 1); return [x + ux * t, z + uz * t]; });
        return { a: [x - ux * h, z - uz * h], b: [x + ux * h, z + uz * h], y: y - D, floor, cols, wall: c.barrier || near < 3 ? wall[1] : wall[2], kind: c.kind, barrier: c.barrier, deck: R, s: c.s, e };
      };
      const sites = cands.map(site).filter(Boolean);
      // every median; then an island wherever a span is still too long, nearest that span's middle
      const chosen = sites.filter((p) => p.kind === 'median');
      for (let it = 0; it < 8; it++) {
        const at = [s0, ...chosen.map((p) => p.s).sort((p, q) => p - q), s1];
        let best = null;
        for (let k = 0; k + 1 < at.length; k++) {
          if (at[k + 1] - at[k] <= SPAN) continue;
          const mid = (at[k] + at[k + 1]) / 2;
          for (const p of sites) if (!chosen.includes(p) && p.s > at[k] + 4 && p.s < at[k + 1] - 4 && (!best || Math.abs(p.s - mid) < Math.abs(best.s - mid))) best = p;
        }
        if (!best) break;
        chosen.push(best);
      }
      chosen.sort((p, q) => p.s - q.s);
      const at = [s0, ...chosen.map((p) => p.s), s1], len = at.slice(1).map((v, k) => v - at[k]);
      spans.push({ deck: R, name: R.r.n || R.st.cls, at: [S[ins[0]][0], S[ins[0]][1]], spans: len, long: Math.max(...len) > SPAN + 4 });
      // one pier line where two decks' lines meet (a junction on the deck): the first one placed
      for (const p of chosen) {
        const dup = piers.find((q) => Math.hypot((q.a[0] + q.b[0]) / 2 - (p.a[0] + p.b[0]) / 2, (q.a[1] + q.b[1]) / 2 - (p.a[1] + p.b[1]) / 2) < Math.max(ds(q.a, q.b), ds(p.a, p.b)) / 2 + 1.5 && segDist(p, q) < 2.5);
        if (!dup) piers.push(p);
      }
    }
  }
  // colliders: each column up to the cap, the base as squares along its line inside its width
  for (const p of piers) {
    const r = col / 2, ux = (p.b[0] - p.a[0]) / ds2(p), uz = (p.b[1] - p.a[1]) / ds2(p);
    for (const [x, z] of p.cols) boxes.push([x - r, p.floor - 0.5, x + r, p.y - cap[1], z - r, z + r]);
    const q = wall[0] / 2 / (Math.abs(ux) + Math.abs(uz)), c = midOf(p), L = p.e + PIER.wallOver;
    for (let t = -L + q; t <= L - q + 1e-6; t += q) { const x = c[0] + ux * t, z = c[1] + uz * t; boxes.push([x - q, p.floor - 0.5, x + q, p.floor + p.wall, z - q, z + q]); }
  }
  return { piers, spans, boxes };
}

const ds2 = (p) => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1;
const midOf = (p) => [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2];
/** The distance between two pier lines' caps (segments a -> b). */
function segDist(p, q) {
  const d = (x, z, s) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s.a[0] + dx * t - x, s.a[1] + dz * t - z); };
  return Math.min(d(...p.a, q), d(...p.b, q), d(...q.a, p), d(...q.b, p));
}

/** A plan's piers as plain concrete boxes into a SolidBuf (a cutting without the wall kit). */
export function solidPiers(S, { piers }) {
  const { col, cap, wall, wallOver } = PIER, C = [0.6, 0.59, 0.56];
  for (const p of piers) {
    const [cx, cz] = midOf(p), L = ds2(p), ang = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
    S.box(cx, p.y - cap[1], cz, L, cap[1], cap[0], ang, C);
    S.box(cx, p.floor - 0.1, cz, 2 * (p.e + wallOver), p.wall + 0.1, wall[0], ang, C);
    for (const [x, z] of p.cols) S.box(x, p.floor + p.wall, z, col, p.y - cap[1] - p.floor - p.wall, col, ang, C);
  }
}
