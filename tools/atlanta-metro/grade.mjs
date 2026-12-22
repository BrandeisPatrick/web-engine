// Grade the ground along the roads: what the survey shows where a street runs over an old cutting, beside a railway's
// embankment or through a hill is not the street's own slope (bare earth has no bridges), and the map draws every street
// from the ground under it. Roads are moved as little as their steepest grade allows, and the ground is moved with them.
//
//   gradeRoads(roads, grids, heightAt) -> { nodes, over: [before, after], moved: [mean, most] }
//
// roads: the map's ({ p: [[x, z], ...], c: class, n: name }); grids: [{ x0, z0, cell, nx, nz, h: Float32Array (m) }], changed in
// place; heightAt(x, z): the ground as the game samples it from those grids.

/** The steepest a road of a class runs (m per m of the map). */
export const GRADE = {
  motorway: 0.04, trunk: 0.05, motorway_link: 0.06, trunk_link: 0.06, primary: 0.07, primary_link: 0.07, secondary: 0.075, secondary_link: 0.06,
  tertiary: 0.085, tertiary_link: 0.085, unclassified: 0.09, residential: 0.09, living_street: 0.09, busway: 0.08, service: 0.1,
};
const STEP = 10;            // m between the points a road is measured at
const LONG = 60;            // a freeway's own profile is smoothed over about this far (m)
const EVEN = 72;            // passes of [1 2 1] / 4 that smooth so far
const ROUNDS = 18;          // the ground is a smooth sheet over 20 m cells: it takes a few goes to bring it to the roads
const BESIDE = [26, 0.1];   // roads this near each other (m) share one ground: the slope between them, joined or not
const TWIN = 0.02;          // the two halves of one road, side by side: nearly level across
const SLACK = 0.92;         // aim under the limit, what is left of a bump stays within it

export function gradeRoads(roads, grids, heightAt) {
  const at = new Map(), xs = [], zs = [], ea = [], eb = [], el = [], eg = [], next = [], name = [], ux = [], uz = [];
  const node = (x, z) => {
    const k = `${Math.round(x * 10)},${Math.round(z * 10)}`;
    let i = at.get(k);
    if (i === undefined) { i = xs.length; at.set(k, i); xs.push(x); zs.push(z); next.push(null); name.push(null); ux.push(0); uz.push(0); }
    return i;
  };
  for (const r of roads) {
    const g = GRADE[r.c];
    if (!g || !r.p || r.p.length < 2) continue;
    const fast = r.c === 'motorway';
    let last = node(...r.p[0]);
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / STEP));
      for (let j = 1; j <= n; j++) {
        const q = node(ax + (bx - ax) * j / n, az + (bz - az) * j / n);
        if (q === last) continue;
        ea.push(last); eb.push(q); el.push(L / n); eg.push(g * SLACK);
        name[q] = name[last] = r.n || null; ux[q] = ux[last] = (bx - ax) / L; uz[q] = uz[last] = (bz - az) / L;
        if (fast) { (next[last] ||= []).push(q); (next[q] ||= []).push(last); }
        last = q;
      }
    }
  }
  const limit = eg.map((v) => v / SLACK);
  const own = ea.length, n = xs.length, cells = new Map(), [B, slope] = BESIDE; // the road's own pieces, then the ties
  for (let i = 0; i < n; i++) { const k = `${Math.floor(xs[i] / B)},${Math.floor(zs[i] / B)}`, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  for (let i = 0; i < n; i++) for (let cz = Math.floor(zs[i] / B) - 1, ez = cz + 2; cz <= ez; cz++) for (let cx = Math.floor(xs[i] / B) - 1, ex = cx + 2; cx <= ex; cx++) for (const j of cells.get(`${cx},${cz}`) || []) {
    const d = j > i ? Math.hypot(xs[i] - xs[j], zs[i] - zs[j]) : Infinity;
    if (d >= B) continue;
    // (twins: the same name, running the same way, across from each other)
    const across = Math.abs((xs[j] - xs[i]) * ux[i] + (zs[j] - zs[i]) * uz[i]) < 0.4 * d, twin = name[i] && name[i] === name[j] && across && Math.abs(ux[i] * ux[j] + uz[i] * uz[j]) > 0.9;
    ea.push(i); eb.push(j); el.push(Math.max(4, d)); eg.push(twin ? TWIN : slope);
  }
  const m = ea.length, h = new Float64Array(n), h0 = new Float64Array(n), t = new Float64Array(n);
  const steep = () => { let c = 0; for (let e = 0; e < own; e++) if (el[e] > 2 && Math.abs(h0[ea[e]] - h0[eb[e]]) > limit[e] * el[e] * 1.1) c++; return c; };
  const first = new Float64Array(n), over = [];
  for (let round = 0; round <= ROUNDS; round++) {
    for (let i = 0; i < n; i++) h[i] = h0[i] = heightAt(xs[i], zs[i]);
    if (round) for (let e = 0; e < own; e++) if (el[e] > 2 && Math.abs(h0[ea[e]] - h0[eb[e]]) > limit[e] * el[e]) eg[e] *= 0.8; // (still too steep: aim lower)
    if (!round) first.set(h0);
    if (!round || round === ROUNDS) over.push(steep());
    if (round === ROUNDS) break;
    if (round < 3) for (let p = 0; p < EVEN; p++) { // a freeway is laid out, it does not follow every rise
      for (let i = 0; i < n; i++) { const w = next[i]; let s = 0; if (w && w.length > 1) { for (const j of w) s += h[j]; t[i] = (h[i] + s / w.length) / 2; } else t[i] = h[i]; }
      h.set(t);
    }
    // too steep a piece: both ends give way by half, over and over (each way, so a bump goes out along the road evenly)
    for (let p = 0, worst = 1; p < 600 && worst > 0.02; p++) {
      worst = 0;
      for (let k = 0; k < m; k++) {
        const e = p & 1 ? m - 1 - k : k, a = ea[e], b = eb[e], d = h[b] - h[a], x = Math.abs(d) - eg[e] * el[e];
        if (x <= 0) continue;
        if (x > worst) worst = x;
        const c = Math.sign(d) * x / 2; h[a] += c; h[b] -= c;
      }
    }
    for (const g of grids) {
      const s = g.cell * 1.1, r = g.cell * 3.2, up = new Float32Array(g.nx * g.nz), w = new Float32Array(g.nx * g.nz), even = STEP / g.cell;
      for (let q = 0; q < n; q++) {
        const c = h[q] - h0[q], fx = (xs[q] - g.x0) / g.cell, fz = (zs[q] - g.z0) / g.cell, R = r / g.cell;
        for (let k = Math.max(0, Math.ceil(fz - R)); k <= Math.min(g.nz - 1, fz + R); k++) for (let i = Math.max(0, Math.ceil(fx - R)); i <= Math.min(g.nx - 1, fx + R); i++) {
          const dx = (i - fx) * g.cell, dz = (k - fz) * g.cell, v = Math.exp(-(dx * dx + dz * dz) / (2 * s * s)) * even;
          up[k * g.nx + i] += v * c; w[k * g.nx + i] += v;
        }
      }
      for (let q = 0; q < up.length; q++) if (w[q] > 0) g.h[q] += up[q] / (w[q] + 0.08);
    }
  }
  let sum = 0, most = 0;
  for (let i = 0; i < n; i++) { const d = Math.abs(h0[i] - first[i]); sum += d; if (d > most) most = d; }
  return { nodes: n, over, moved: [sum / n, most] };
}
