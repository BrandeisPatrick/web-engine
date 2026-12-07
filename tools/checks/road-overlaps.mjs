// A quick count, from the map data, of the two map shapes that put two road strips on the same ground (where the GPU
// cannot order them and the road flashes as the camera moves):
//   split  two one-way roads joining the same two junctions, under 150 m and less than 25 m apart (one road drawn as
//          two strips round a small island: North Avenue at Piedmont Avenue, the place the owner saw flashing);
//   side   two roads on the same level running closer than half their carriageways added (lanes x lane width, less
//          1.5 m), 18 m or more from a junction, over 9 m or more.
// Centre lines and standard lane widths only, not the surfaces the game draws: a list of suspects, not of proven faults
// (many side-by-side cases are ramps joining a freeway, which the merge code draws as one surface). The exact checker
// on the drawn surfaces is a separate gate (docs/CHECKS.md). With --draw, a map of each city with the places marked.
//   node tools/checks/road-overlaps.mjs [city | city.json ...] [--draw=out.png | out.svg]   (default: the four cities)
import { roadStyle } from '../../src/world/RoadNetwork.js';
import { isMain } from '../cli.mjs';
import { CITY_PAGE, cityMap, parseArgs, saveSvg } from './lib.mjs';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (p) => p.reduce((s, q, i) => (i ? s + dist(p[i - 1], q) : 0), 0);
function sample(p, step = 3) {
  const out = [];
  for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.floor(dist(a, b) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  out.push(p[p.length - 1]);
  return out;
}
const bucket = (cell) => { const m = new Map(); return { add(pt, v) { const k = `${Math.floor(pt[0] / cell)},${Math.floor(pt[1] / cell)}`; if (!m.has(k)) m.set(k, []); m.get(k).push(v); },
  *near(pt) { const cx = Math.floor(pt[0] / cell), cz = Math.floor(pt[1] / cell); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) yield* m.get(`${cx + dx},${cz + dz}`) || []; } }; };

/** The suspects in one baked map: { roads, splits: [{ at, L, sep, name }], side: [{ at, L, a, b }] }. */
export function scanOverlaps(data) {
  const roads = data.roads.filter((r) => r.p && r.p.length > 1).map((r) => ({ r, st: roadStyle(r) })).filter(({ st }) => st.drivable && !st.minor)
    .map(({ r, st }) => ({ p: r.p, w: st.lanes * st.laneW || 2 * st.hw, ly: r.ly || 0, o: !!r.o, n: r.n || r.c, x: r.x || [] }));
  const J = bucket(20);
  for (const r of roads) for (const i of [0, r.p.length - 1, ...r.x]) if (r.p[i]) J.add(r.p[i], r.p[i]);
  const jdist = (pt) => { let m = Infinity; for (const q of J.near(pt)) m = Math.min(m, dist(pt, q)); return m; };
  // splits: one-way pairs with the same two ends (1.5 m)
  const key = (pt) => `${Math.round(pt[0] / 1.5)},${Math.round(pt[1] / 1.5)}`, ends = new Map();
  roads.forEach((r, i) => { if (!r.o) return; const a = key(r.p[0]), b = key(r.p[r.p.length - 1]); if (a === b) return; const k = [a, b].sort().join('|'); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); });
  const splits = [];
  for (const ix of ends.values()) for (let a = 0; a < ix.length; a++) for (let b = a + 1; b < ix.length; b++) {
    const A = roads[ix[a]], B = roads[ix[b]], L = Math.max(length(A.p), length(B.p));
    if (A.ly !== B.ly || L > 150) continue;
    const sb = sample(B.p), sep = Math.max(...sample(A.p).map((s) => Math.min(...sb.map((t) => dist(s, t)))));
    if (sep < 25) splits.push({ at: [Math.round(A.p.reduce((s, q) => s + q[0], 0) / A.p.length), Math.round(A.p.reduce((s, q) => s + q[1], 0) / A.p.length)], L: Math.round(L), sep: +sep.toFixed(1), name: A.n || B.n });
  }
  // side by side: samples every 3 m closer to another road than half the widths added (less 1.5 m), away from junctions
  const H = bucket(15), S = [];
  roads.forEach((r, i) => { for (const s of sample(r.p)) { S.push([s, i]); H.add(s, [s, i]); } });
  const cl = new Map();
  for (const [s, i] of S) {
    const A = roads[i];
    if (jdist(s) < 18) continue;
    for (const [t, j] of H.near(s)) {
      if (j === i || roads[j].ly !== A.ly || dist(s, t) >= (A.w + roads[j].w) / 2 - 1.5) continue;
      const k = `${Math.floor(s[0] / 40)},${Math.floor(s[1] / 40)}`; if (!cl.has(k)) cl.set(k, []); cl.get(k).push([s, i, j]); break;
    }
  }
  const side = [...cl.values()].filter((v) => v.length >= 3).map((v) => ({ at: [0, 1].map((c) => Math.round(v.reduce((s, q) => s + q[0][c], 0) / v.length)), L: v.length * 3, a: roads[v[0][1]].n, b: roads[v[0][2]].n }));
  return { roads: roads.length, splits, side };
}

/** One panel per city: the roads, the splits (orange rings) and the side-by-side places (red dots). */
export function drawOverlaps(list) {
  const P = 560, pad = 20, cols = Math.min(2, list.length), rows = Math.ceil(list.length / cols), W = cols * P + (cols + 1) * pad, Hh = rows * (P + 46) + (rows + 1) * pad + 110;
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" font-family="Helvetica, Arial, sans-serif"><rect width="${W}" height="${Hh}" fill="#fff"/>`,
    `<text x="${pad}" y="30" font-size="20" font-weight="bold" fill="#111">Where two road strips may share the same ground (a first count from the map data)</text>`];
  list.forEach(({ name, data, res }, k) => {
    const roads = data.roads.filter((r) => r.p && r.p.length > 1 && roadStyle(r).drivable), xs = roads.flatMap((r) => r.p.map((q) => q[0])), zs = roads.flatMap((r) => r.p.map((q) => q[1]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), sc = Math.min(P / (x1 - x0), P / (z1 - z0));
    const px = pad + (k % cols) * (P + pad), py = 50 + pad + Math.floor(k / cols) * (P + 46 + pad), ox = px + (P - (x1 - x0) * sc) / 2, oy = py + 34 + (P - (z1 - z0) * sc) / 2;
    const T = (p) => [ox + (p[0] - x0) * sc, oy + (p[1] - z0) * sc];
    o.push(`<text x="${px}" y="${py + 20}" font-size="17" font-weight="bold" fill="#111">${name}: ${res.splits.length} short splits, ${res.side.length} side-by-side</text>`,
      `<rect x="${px}" y="${py + 30}" width="${P}" height="${P + 8}" fill="#f6f6f4" stroke="#cfcfcf"/>`);
    for (const big of [false, true]) o.push(`<path d="${roads.filter((r) => /^(motorway|trunk|primary)/.test(r.c) === big).map((r) => 'M' + r.p.map((q) => T(q).map((v) => v.toFixed(1)).join(' ')).join(' L')).join(' ')}" fill="none" stroke="${big ? '#8f8f8f' : '#c4c4c4'}" stroke-width="${big ? 1.4 : 0.6}"/>`);
    for (const s of res.side) { const [cx, cz] = T(s.at); o.push(`<circle cx="${cx.toFixed(1)}" cy="${cz.toFixed(1)}" r="4" fill="#d62f2f" fill-opacity="0.8"/>`); }
    for (const s of res.splits) { const [cx, cz] = T(s.at); o.push(`<circle cx="${cx.toFixed(1)}" cy="${cz.toFixed(1)}" r="7" fill="none" stroke="#e08a00" stroke-width="2.6"/>`); }
  });
  const ly = Hh - 38;
  o.push(`<circle cx="${pad + 8}" cy="${ly - 5}" r="7" fill="none" stroke="#e08a00" stroke-width="2.6"/><text x="${pad + 24}" y="${ly}" font-size="14" fill="#111">short split: one road drawn as two strips round a small island</text>`,
    `<circle cx="${pad + 8}" cy="${ly + 19}" r="4" fill="#d62f2f"/><text x="${pad + 24}" y="${ly + 24}" font-size="14" fill="#111">two roads side by side, closer than they are wide, away from a junction (many are ramps joining a freeway)</text></svg>`);
  return { svg: o.join('\n'), w: W, h: Hh };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), list = (a._.length ? a._ : Object.keys(CITY_PAGE)).map((c) => { const m = cityMap(c); return { ...m, res: scanOverlaps(m.data) }; });
  for (const { name, res } of list) {
    console.log(`${name}: ${res.roads} drivable roads; short splits ${res.splits.length}; side by side away from junctions ${res.side.length}`);
    for (const e of [...res.splits].sort((p, q) => p.L - q.L).slice(0, 8)) console.log(`   split  ${e.name} at ${e.at}: ${e.L} m long, ${e.sep} m apart`);
    for (const e of [...res.side].sort((p, q) => q.L - p.L).slice(0, 8)) console.log(`   side   ${e.a} / ${e.b} at ${e.at}: about ${e.L} m`);
  }
  if (a.draw) { const { svg, w, h } = drawOverlaps(list); await saveSvg(svg, a.draw, w, h); console.log(`wrote ${a.draw}`); }
}
