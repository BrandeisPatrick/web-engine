// Vertical curves for a deck's profile (docs/WORLD_STANDARD.md rule 2.4). The deck solve (RoadNetwork.solveBridges)
// gives straight grades that meet at kinks: a ramp's foot, its top, a crest over a crossing. A car felt each kink as a
// jolt. easeProfile rounds them: the smoothest profile (least change of grade, squared, along it) that stays close to the
// solved one, passes through its pinned points (grounded and held nodes, the ends of a chain) and never goes below its
// lower bounds (what passes under it, the ground). Pure: no scene, no network.

/**
 * @param {number[]} s   sample positions along the chain (m, increasing; about BRIDGE.ease.step apart)
 * @param {number[]} P   the solved heights there
 * @param {Uint8Array|number[]} pin  1: the height stays P
 * @param {number[]} lb  lower bounds (-Infinity: none)
 * @param {number} len   how far a kink is rounded (m): the smoothing length; longer is gentler and moves the deck more
 * @param {boolean} [over]  a sample held at its lower bound is let go again where the curve would rather pass above it (a
 *   crest rounded over a crossing); off, the profile keeps to the bound wherever it once reached it
 * @returns {Float64Array} the eased heights
 */
export function easeProfile(s, P, pin, lb, len, over = false) {
  const n = s.length, mu = 1 / len ** 4, fix = Uint8Array.from(pin), val = Float64Array.from(P), S = Float64Array.from(P);
  const M = normal(s, P, mu);
  for (let round = 0; round < (over ? 60 : 12); round++) {
    solve(M, fix, val, S);
    let more = false;
    if (over && round < 48) { const g = pull(M, P, S); for (let i = 0; i < n; i++) if (fix[i] && !pin[i] && g[i] < -1e-12) { fix[i] = 0; more = true; } }
    for (let i = 0; i < n; i++) if (!fix[i] && S[i] < lb[i] - 1e-4) { fix[i] = 1; val[i] = lb[i]; more = true; }
    if (!more) break;
  }
  return S;
}

// least squares: sum over inner samples of w (change of grade per metre)^2 + mu w (S - P)^2, the fixed samples held;
// the normal equations are a band of width 2 (d0, d1, d2; b), solved by a banded Cholesky. They are the same for every
// round of a profile but for the samples it holds. k0 .. k2: the change of grade at a sample from the three heights round
// it, w its share of the length, m = mu w. The arrays are kept from one profile to the next (room: samples)
const ROWS = ['w', 'm', 'k0', 'k1', 'k2', 'd0', 'd1', 'd2', 'b', 'e0', 'e1', 'e2', 'c', 'l0', 'l1', 'l2', 'y', 'g'], M = { n: 0, room: 0 };
function normal(s, P, mu) {
  const n = M.n = s.length;
  if (M.room < n) { M.room = 2 * n; for (const r of ROWS) M[r] = new Float64Array(M.room); }
  const { w, m, k0, k1, k2, d0, d1, d2, b } = M;
  d0.fill(0, 0, n); d1.fill(0, 0, n); d2.fill(0, 0, n);
  for (let i = 0; i < n; i++) {
    const v = w[i] = ((i + 1 < n ? s[i + 1] - s[i] : 0) + (i ? s[i] - s[i - 1] : 0)) / 2;
    m[i] = mu * v; d0[i] += m[i]; b[i] = m[i] * P[i];
    if (i === 0 || i === n - 1) continue;
    const a = s[i] - s[i - 1], c = s[i + 1] - s[i], p = k0[i] = 2 / (a * (a + c)), q = k1[i] = -2 / (a * c), r = k2[i] = 2 / (c * (a + c));
    d0[i - 1] += v * p * p; d1[i] += v * q * p; d0[i] += v * q * q; d2[i + 1] += v * r * p; d1[i + 1] += v * r * q; d0[i + 1] += v * r * r;
  }
  return M;
}

// the slope of that sum at every sample: below zero, the curve would rather pass higher there
function pull({ n, w, m, k0, k1, k2, g }, P, S) {
  g.fill(0, 0, n);
  for (let i = 0; i < n; i++) {
    g[i] += m[i] * (S[i] - P[i]);
    if (i === 0 || i === n - 1) continue;
    const v = w[i] * (k0[i] * S[i - 1] + k1[i] * S[i] + k2[i] * S[i + 1]);
    g[i - 1] += v * k0[i]; g[i] += v * k1[i]; g[i + 1] += v * k2[i];
  }
  return g;
}

function solve(M, fix, val, x) {
  const { n, d0: m0, d1: m1, d2: m2, b: mb, e0: d0, e1: d1, e2: d2, c: b, l0, l1, l2, y } = M;
  for (let i = 0; i < n; i++) { d0[i] = m0[i]; d1[i] = m1[i]; d2[i] = m2[i]; b[i] = mb[i]; }
  // fixed samples: their rows become S = val, their columns move to the right-hand side
  for (let i = 0; i < n; i++) {
    if (fix[i]) continue;
    if (i >= 1 && fix[i - 1]) { b[i] -= d1[i] * val[i - 1]; d1[i] = 0; }
    if (i >= 2 && fix[i - 2]) { b[i] -= d2[i] * val[i - 2]; d2[i] = 0; }
    if (i + 1 < n && fix[i + 1]) { b[i] -= d1[i + 1] * val[i + 1]; }
    if (i + 2 < n && fix[i + 2]) { b[i] -= d2[i + 2] * val[i + 2]; }
  }
  for (let i = 0; i < n; i++) if (fix[i]) {
    d0[i] = 1; b[i] = val[i]; d1[i] = 0; d2[i] = 0;
    if (i + 1 < n) d1[i + 1] = 0;
    if (i + 2 < n) d2[i + 2] = 0;
  }
  for (let i = 0; i < n; i++) {
    l2[i] = i >= 2 ? d2[i] / l0[i - 2] : 0;
    l1[i] = i >= 1 ? (d1[i] - l2[i] * (i >= 2 ? l1[i - 1] : 0)) / l0[i - 1] : 0;
    l0[i] = Math.sqrt(Math.max(1e-12, d0[i] - l1[i] * l1[i] - l2[i] * l2[i]));
    y[i] = (b[i] - (i >= 1 ? l1[i] * y[i - 1] : 0) - (i >= 2 ? l2[i] * y[i - 2] : 0)) / l0[i];
  }
  for (let i = n - 1; i >= 0; i--) x[i] = (y[i] - (i + 1 < n ? l1[i + 1] * x[i + 1] : 0) - (i + 2 < n ? l2[i + 2] * x[i + 2] : 0)) / l0[i];
}
