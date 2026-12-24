// A loop ramp's traffic lane keeps to its own level where it passes the ramp's beginning (TrafficSim.js edgeRefHeight).
import assert from 'node:assert/strict';
import { edgeRefHeight } from '../src/world/TrafficSim.js';

// off a deck 7 m up, 270 degrees round, down to the road below and on across the way it came by
const pts = [], hs = [], R = 60;
for (let x = -88; x < 0; x += 5) pts.push([x, 0]);
for (let a = 0; a <= 270; a += 5) pts.push([R * Math.sin(a * Math.PI / 180), R - R * Math.cos(a * Math.PI / 180)]);
for (let z = 55; z >= -20; z -= 5) pts.push([-R, z]);
const cum = pts.map((p, i) => 0); for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
const L = cum.at(-1); for (const c of cum) hs.push(7 * Math.max(0, 1 - c / (L * 0.7)));
const ramp = { pts, hs };
for (let i = 1; i < pts.length; i++) for (const t of [0, 0.25, 0.5, 0.75]) {
  const p = pts[i - 1].map((v, k) => v + (pts[i][k] - v) * t), s = cum[i - 1] + (cum[i] - cum[i - 1]) * t, want = hs[i - 1] + (hs[i] - hs[i - 1]) * t;
  // the lane beside the centre line, and its place along the ramp known to a few per cent
  const dx = (pts[i][0] - pts[i - 1][0]) / (cum[i] - cum[i - 1]), dz = (pts[i][1] - pts[i - 1][1]) / (cum[i] - cum[i - 1]);
  for (const side of [-2, 0, 2]) for (const slip of [-0.05, 0, 0.05]) {
    const h = edgeRefHeight(ramp, p[0] - dz * side, p[1] + dx * side, Math.max(0, Math.min(1, s / L + slip)));
    assert.ok(Math.abs(h - want) < 0.35, `${s.toFixed(0)} of ${L.toFixed(0)} m: ${h.toFixed(2)} m, not ${want.toFixed(2)}`);
  }
}
console.log('PASS a loop ramp keeps to its own level where it meets its beginning');
