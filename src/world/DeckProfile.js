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
  const n = s.length, mu = 1 / len ** 4, fix = Uint8Array.from(pin), val = Float64Array.from(P);
  let S = Float64Array.from(P);
  for (let round = 0; round < (over ? 60 : 12); round++) {
    S = solve(s, P, fix, val, mu);
    let more = false;
    if (over && round < 48) { const g = pull(s, P, S, mu); for (let i = 0; i < n; i++) if (fix[i] && !pin[i] && g[i] < -1e-12) { fix[i] = 0; more = true; } }
    for (let i = 0; i < n; i++) if (!fix[i] && S[i] < lb[i] - 1e-4) { fix[i] = 1; val[i] = lb[i]; more = true; }
    if (!more) break;
  }
  return S;
}

// the slope of that sum at every sample: below zero, the curve would rather pass higher there
function pull(s, P, S, mu) {
  const n = s.length, g = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = ((i + 1 < n ? s[i + 1] - s[i] : 0) + (i ? s[i] - s[i - 1] : 0)) / 2;
    g[i] += mu * w * (S[i] - P[i]);
    if (i === 0 || i === n - 1) continue;
    const a = s[i] - s[i - 1], c = s[i + 1] - s[i], k = [2 / (a * (a + c)), -2 / (a * c), 2 / (c * (a + c))], v = w * (k[0] * S[i - 1] + k[1] * S[i] + k[2] * S[i + 1]);
    for (let p = 0; p < 3; p++) g[i - 1 + p] += v * k[p];
  }
  return g;
}

// least squares: sum over inner samples of w (change of grade per metre)^2 + mu w (S - P)^2, the fixed samples held;
// the normal equations are a band of width 2, solved by a banded Cholesky
function solve(s, P, fix, val, mu) {
  const n = s.length, d0 = new Float64Array(n), d1 = new Float64Array(n), d2 = new Float64Array(n), b = new Float64Array(n);
  const add = (i, j, v) => { if (i === j) d0[i] += v; else if (i - j === 1) d1[i] += v; else if (i - j === 2) d2[i] += v; };
  for (let i = 0; i < n; i++) {
    const w = ((i + 1 < n ? s[i + 1] - s[i] : 0) + (i ? s[i] - s[i - 1] : 0)) / 2;
    d0[i] += mu * w; b[i] += mu * w * P[i];
    if (i === 0 || i === n - 1) continue;
    const a = s[i] - s[i - 1], c = s[i + 1] - s[i], k = [2 / (a * (a + c)), -2 / (a * c), 2 / (c * (a + c))], idx = [i - 1, i, i + 1];
    for (let p = 0; p < 3; p++) for (let q = 0; q <= p; q++) add(idx[p], idx[q], w * k[p] * k[q]);
  }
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
  const l0 = new Float64Array(n), l1 = new Float64Array(n), l2 = new Float64Array(n), y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    l2[i] = i >= 2 ? d2[i] / l0[i - 2] : 0;
    l1[i] = i >= 1 ? (d1[i] - l2[i] * (i >= 2 ? l1[i - 1] : 0)) / l0[i - 1] : 0;
    l0[i] = Math.sqrt(Math.max(1e-12, d0[i] - l1[i] * l1[i] - l2[i] * l2[i]));
    y[i] = (b[i] - (i >= 1 ? l1[i] * y[i - 1] : 0) - (i >= 2 ? l2[i] * y[i - 2] : 0)) / l0[i];
  }
  for (let i = n - 1; i >= 0; i--) x[i] = (y[i] - (i + 1 < n ? l1[i + 1] * x[i + 1] : 0) - (i + 2 < n ? l2[i + 2] * x[i + 2] : 0)) / l0[i];
  return x;
}
