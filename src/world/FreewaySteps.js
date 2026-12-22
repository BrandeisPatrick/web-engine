// FreewaySteps: a retaining wall where the cutting's floor climbs steeply beside a carriageway (docs/WORLD_STANDARD.md
// 5.12, figures in standard.js INTERSTATE.step). Two carriageways side by side may lie metres apart in height, and the
// floor's lattice joins them with a bank steeper than any ground stands: bare concrete on a slope. By rule, along every
// carriageway's sides: from its paving out, the bank's toe and its top; where it is not planted ground over most of its
// height (FreewayBeds.js) a wall stands at the toe, as high as the bank, level ground behind it over to the top.
//
//   planSteps(...) -> [{ run, cap, pave, high }]
//     run    [[x, z, foot, top, nx, nz], ...]  as Cutting.js wallRuns: the wall kit places its panels, coping, barrier
//            and fence along it (MapWorld)
//     cap    [[x, z, X, Z, y, planted], ...]   the level ground behind the wall: from the wall (x, z) to the bank's top (X, Z)
//     pave   [[x, z, nx, nz, y], ...]          along the run: the height of the paving in front, which its floor keeps up to
//            the wall (CutSurface.lines: the lattice's bank may start a metre inside the paving where the gap is narrow)
//     high   [[x, z] | null, ...]  the line of the barrier the upper carriageway needs there (null: none at that point)
import { INTERSTATE as I } from './standard.js';
import { lineBoxes } from './Cutting.js';

const D = 2; // m between the samples along a road

/** The points of P (their first two numbers) a line within tol of it needs: indices. */
function corners(P, tol) {
  const keep = [0, P.length - 1], st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(), dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], L = Math.hypot(dx, dz) || 1e-9; let m = -1, md = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((P[i][0] - P[a][0]) * dz - (P[i][1] - P[a][1]) * dx) / L; if (d > md) { md = d; m = i; } }
    if (m > 0) { keep.push(m); st.push([a, m], [m, b]); }
  }
  return keep.sort((p, q) => p - q);
}
/** f over the samples within r of each (its least, greatest or mean). */
const over = (V, r, f) => V.map((_, i) => f(V.slice(Math.max(0, i - r), i + r + 1)));
const least = (v) => Math.min(...v), most = (v) => Math.max(...v), mean = (v) => v.reduce((s, q) => s + q, 0) / v.length;

/**
 * @param {{ chains: any[], near: (x: number, z: number) => boolean, floor: (x: number, z: number) => number, cut: any, top: (x: number, z: number) => number,
 *   paveF: any, planted: (x: number, z: number) => boolean, side: (x: number, z: number) => number }} o
 *   near: whether the floor's pages hold a point; paveF: m to the nearest paving; planted: a bed will lie there; side: -1 on
 *   the left of the nearest main carriageway, 1 elsewhere
 */
export function planSteps({ chains, near, floor, cut, top, paveF, planted, side }) {
  const T = I.step, out = [];
  /** The bank beside sample i: { u, ua: toe and top (m from the centre line), yl, yh: their heights, y: the paving's, ring }, or null. */
  const bank = (ch, i, s) => {
    const nx = -ch.dz[i] * s, nz = ch.dx[i] * s, e = s > 0 ? ch.eR[i] : ch.eL[i], at = (u) => [ch.x[i] + nx * u, ch.z[i] + nz * u];
    const [px, pz] = at(e - 0.5), in3 = floor(...at(e - 3)); let y = floor(px, pz),  toe = null, yl = 0, bare = 0;
    if (!cut.inside(px, pz)) return null;
    const done = (u, yh, ring) => (yh - yl >= T.low ? { u: toe, ua: u, yl, yh, y: in3, ring, bare } : null);
    for (let u = e; u <= e + T.reach; u += 0.5) {
      const [x, z] = at(u);
      if (!cut.inside(x, z)) { // the ground beyond the cutting: as high as the floor here, or behind a wall of its own
        if (toe === null) return null;
        let a = u - 0.5, b = u; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (cut.inside(...at(m))) a = m; else b = m; }
        const f = Math.max(y, floor(...at(a))), t = top(...at(b)); bare += Math.max(0, f - y); // (at the outline itself)
        return done(b, t - f < I.wall ? Math.max(t, f) : f, true);
      }
      const f = floor(x, z), road = u > e + 1.5 && paveF.at(x, z) < 0.1;
      if (toe === null) { if (road) return null; if (f - y > T.steep / 2) { toe = u - 0.5; yl = toe < e + 1.5 && Math.abs(y - in3) < 0.6 ? Math.min(y, in3) : y; } }
      if (toe !== null) {
        if (f - y > 0 && !planted(x, z)) bare += f - y;
        if (road || f - y < T.steep / 4) { const r = done(u, f, false); if (r || road) return r; toe = null; bare = 0; }
      }
      y = f;
    }
    return null;
  };
  const flush = (ch, s, J) => { // the samples [i, bank] of one bank -> a wall
    while (J.length && J[0][1].yh - J[0][1].yl < T.end) J.shift();
    while (J.length && J[J.length - 1][1].yh - J[J.length - 1][1].yl < T.end) J.pop();
    if (J.length * D < T.run || most(J.map(([, b]) => b.yh - b.yl)) < T.min) return;
    const edge = (i) => (s > 0 ? ch.eR[i] : ch.eL[i]), at = (i, u) => [ch.x[i] - ch.dz[i] * s * u, ch.z[i] + ch.dx[i] * s * u];
    const U = over(over(J.map(([, b]) => b.u), 3, least), 3, mean).map((u, j) => Math.max(u - 0.25, edge(J[j][0]) + T.off));
    const Y = over(over(J.map(([, b]) => b.yl), 1, least), 2, mean), H = over(over(J.map(([, b]) => b.yh), 1, most), 2, mean), A = over(J.map(([, b]) => b.ua), 1, most).map((u, j) => Math.max(u + 0.3, U[j] + 0.4));
    const P = J.map(([i], j) => at(i, U[j])), F = J.map(([i], j) => at(i, A[j])), run = [], cap = [], pave = [], high = [];
    const K = corners(P, 0.15);
    for (let k = 0; k + 1 < K.length; k++) {
      const a = K[k], b = K[k + 1], dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
      let n = [-dz / L, dx / L]; const c = ch.x[J[a][0]] - P[a][0], d = ch.z[J[a][0]] - P[a][1]; if (n[0] * c + n[1] * d < 0) n = [-n[0], -n[1]];
      const m = Math.max(1, Math.round(L / 3));
      for (let q = 0; q <= m; q++) {
        if (q === 0 && run.length) { run[run.length - 1][4] = n[0]; run[run.length - 1][5] = n[1]; continue; }
        const t = q / m, j = a + (b - a) * t, j0 = Math.floor(j), j1 = Math.min(J.length - 1, j0 + 1), g = j - j0, x = P[a][0] + dx * t, z = P[a][1] + dz * t, y = H[j0] + (H[j1] - H[j0]) * g;
        const foot = Math.min(Y[j0] + (Y[j1] - Y[j0]) * g, floor(x + n[0] * 0.3, z + n[1] * 0.3), floor(x + n[0] * 0.9, z + n[1] * 0.9)); // (never over the ground in front)
        const X = F[j0][0] + (F[j1][0] - F[j0][0]) * g, Z = F[j0][1] + (F[j1][1] - F[j0][1]) * g;
        run.push([x, z, foot, y, n[0], n[1]]);
        pave.push([x, z, n[0], n[1], J[j0][1].y + (J[j1][1].y - J[j0][1].y) * g]);
        cap.push([x, z, X, Z, y, Math.hypot(X - x, Z - z) > T.plant ? 1 : 0]);
      }
    }
    if (run.length < 2) return;
    for (let j = 0; j < J.length; j++) { // the upper carriageway's barrier, where its left side lies there (Roadside's rail stands on its right)
      let u = A[j] + 0.45, p = null;
      if (!J[j][1].ring) for (let q = 0; q < 8 && !p; q++, u -= 0.15) { const w = at(J[j][0], u); if (paveF.at(...w) >= 0.7) p = side(...w) < 0 && u > U[j] + 0.35 ? w : null; if (p) break; }
      high.push(p);
    }
    if (s > 0) high.reverse(); // (the bank on its right)
    out.push({ run, cap, pave, high });
  };
  for (const ch of chains) for (const s of [-1, 1]) {
    let J = [], miss = 0; const B = [];
    for (let i = 0; i < ch.n; i += D) B.push(ch.dk[i] > I.foot || !near(ch.x[i], ch.z[i]) ? null : bank(ch, i, s));
    // (room for a wall: another paving, a ramp's beside a ramp, may lie closer than one)
    const room = (b, i) => { const u = Math.max(b.u - 0.25, (s > 0 ? ch.eR[i] : ch.eL[i]) + T.off); return paveF.at(ch.x[i] - ch.dz[i] * s * u, ch.z[i] + ch.dx[i] * s * u) > 0.3; };
    const bare = B.map((b, j) => { if (!b || !room(b, j * D)) return false; let p = 0, q = 0; for (let k = Math.max(0, j - 8); k <= Math.min(B.length - 1, j + 8); k++) if (B[k]) { p += B[k].bare; q += B[k].yh - B[k].yl; } return p >= T.bare * q; });
    for (let j = 0; j < B.length; j++) {
      const i = j * D, b = bare[j] ? B[j] : null, l = J.length ? J[J.length - 1][1] : null;
      if (b && l && (Math.abs(b.u - l.u) > 3 + 2 * miss)) { flush(ch, s, J); J = []; }
      if (b) { J.push([i, b]); miss = 0; } else if (++miss > 2) { flush(ch, s, J); J = []; }
    }
    flush(ch, s, J);
  }
  return out;
}

/** The walls' colliders: behind the face, up through the parapet (Cutting.js lineBoxes). */
export function stepBoxes(steps, out) {
  for (const { run } of steps) for (let k = 0; k + 1 < run.length; k++) {
    const a = run[k], b = run[k + 1];
    lineBoxes(a, b, [a[4], a[5]], (x, z, t) => [Math.min(a[2], b[2]) - 0.5, a[3] + (b[3] - a[3]) * t + 0.85], out);
  }
}
