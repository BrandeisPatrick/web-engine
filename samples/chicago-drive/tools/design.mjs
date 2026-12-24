// The districts round the Loop, designed (docs/MAP_GUIDE.md step 4, "a city rule"): rules on the baked map for what is
// true of Chicago's data, run after bake-lake-el.mjs and before map-edits.json. The Loop (the map's first box) keeps its
// roads. Run again it finds its work done.
//   seam      the Eisenhower Expressway's two carriageways between the Loop's old west edge (794 m west, where the small
//             map ended them) and its viaduct: the stitch leaves out a way the old map does not carry to its very edge
//   railways  their bridges in a knot laid on the ground; tracks that cross at one level joined there
//   yards     a private service road along or across the tracks of a rail yard is not built: the yards' tracks stand on
//             decks over the streets and their piers would stand in it
//   express   the Kennedy's reversible lanes in its median not built
//   ramps     a ramp tagged bridge with nothing under it (from a street's deck down to an expressway in its cutting) is
//             no bridge; a ramp that leaves a street in the middle of its deck over an expressway in a cutting (the
//             Kennedy's left-hand ramps from Lake to Jackson) is not built: there is no ground beside the deck for it to
//             come down on; a service road across an expressway or a ramp (a maintenance way under a viaduct) is not built
//   viaducts  an expressway's or a ramp's own bridge over a street (Lake Shore Drive over Fullerton Avenue, the Kennedy over Damen)
//             takes in the carriageway EXT m either side of it, its approach: the map's bridge is often under 40 m, too
//             short for a deck that has to climb to its clear height
//   up        the freeway ways of the Loop, and Lake Shore Drive with its ramps the whole way (`up: 1`): at the street's level
//             or above it, as they were built before the map had cuttings. The Kennedy, the Eisenhower, the Dan Ryan and
//             the Stevenson go down under the streets the map carries over them (dress.js CHI_ROADS.cut)
//   streets   cut in two under a viaduct joined, repeated points out
//   feet      a ramp on the ground that goes on over an expressway on a bridge is at the street's level for its last FOOT m
//             (`up` and `down`): the bridge climbs from there, not from the cutting's floor; so is
//             the ground ramp that goes on down from it (`down`)
//   node samples/chicago-drive/tools/design.mjs samples/public/chicago/map/city.json
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: design.mjs <city.json>'); process.exit(1); }
const city = JSON.parse(fs.readFileSync(file, 'utf8'));
const LOOP = { minX: -800, minZ: -1100, maxX: 1500, maxZ: 1750 }, EXT = 100, HOLD = 230, FOOT = 12, TAKE = [[-73, 4376, 45], [-1255, 3228, 125], [-2930, -3108, 130], [-1342, 882, 25], [-2104, -1216, 160]]; // m (TAKE: [x, z, m], an approach taken in though a street's bridge is near)
const inLoop = ([x, z]) => x >= LOOP.minX && x <= LOOP.maxX && z >= LOOP.minZ && z <= LOOP.maxZ;
const r1 = (v) => Math.round(v * 10) / 10, key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);
const segD = (p, a, b) => { const x = b[0] - a[0], z = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + z * t - p[1]); };
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
/** Segments [a, b, item] by 50 m cell; near(p, r): those whose cells touch. */
function grid(items, get, C = 50) {
  const g = new Map();
  for (const it of items) { const p = get(it); for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; for (let x = Math.floor(Math.min(a[0], b[0]) / C); x <= Math.floor(Math.max(a[0], b[0]) / C); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / C); z <= Math.floor(Math.max(a[1], b[1]) / C); z++) { const k = `${x},${z}`; (g.get(k) || g.set(k, []).get(k)).push([a, b, it]); } } }
  return (x0, z0, x1, z1) => { const s = new Set(); for (let x = Math.floor(x0 / C); x <= Math.floor(x1 / C); x++) for (let z = Math.floor(z0 / C); z <= Math.floor(z1 / C); z++) for (const q of g.get(`${x},${z}`) || []) s.add(q); return s; };
}

// ---------------------------------------------------------------- seam
const EIS = 'Eisenhower Expressway', open = (x, z) => city.roads.filter((r) => r.n === EIS).flatMap((r) => [r.p[0], r.p.at(-1)]).find((p) => dist(p, [x, z]) < 2);
for (const [from, to, l] of [[[-1012, 782], [-794, 776], 3], [[-794, 762], [-967, 763], 4]]) {
  const a = open(...from), b = open(...to);
  if (!a || !b || city.roads.some((r) => r.n === EIS && key(r.p[0]) === key(a) && key(r.p.at(-1)) === key([-850, r.p.at(-1)[1]]))) continue;
  // on the ground over Canal Street as under the Old Post Office and through the Loop, on its viaduct from x = -850
  const c = [-850, r1(a[1] + (b[1] - a[1]) * (-850 - a[0]) / (b[0] - a[0]))], way = { c: 'motorway', l, w: l === 3 ? 12.6 : 14.8, o: 1, n: EIS, x: [0, 1] }, ground = { up: 1, down: 1 }, deck = { b: 1, ly: 1, g: [0, 0] };
  city.roads.push({ ...way, p: [[...a], [...c]], ...(a[0] > -850 ? ground : deck) }, { ...way, p: [[...c], [...b]], ...(b[0] > -850 ? ground : deck) });
  console.log(`seam: ${EIS} ${a} > ${b}`);
}

// ---------------------------------------------------------------- up
{
  const free = city.roads.filter((r) => /^(motorway|trunk)/.test(r.c)), lsd = free.filter((r) => /Lake Shore Drive/.test(r.n || '')), up = new Set(lsd);
  for (const r of free) if (r.p.every(inLoop)) up.add(r);
  const at = new Set(lsd.flatMap((r) => r.p.map(key))); // its ramps: links joined to it, and links joined to those
  for (let k = 0; k < 3; k++) for (const r of free) if (/_link$/.test(r.c) && !up.has(r) && r.p.some((p) => at.has(key(p)))) { up.add(r); for (const p of [r.p[0], r.p.at(-1)]) at.add(key(p)); }
  for (const r of up) { r.up = 1; if (!lsd.includes(r) && r.p.every(inLoop) && !r.p.some((p) => p[0] > 900)) r.down = 1; } // (the Eisenhower's end in the Loop: never raised either)
  console.log(`up: ${up.size} freeway ways stay at the street or above it`);
}

// ---------------------------------------------------------------- railways
{
  // where a railway's bridges stand in a knot (under the Dan Ryan's viaduct, two lines crossing on one embankment) its
  // tracks are laid on the ground with level crossings (standard 2.1b), over water apart
  const FLAT = [[-2450, -900, -1700, -560], [-1300, -900, -830, -560], [-2000, 2350, -650, 2560], [-760, 1750, -500, 2700], [-150, 2380, -50, 2520], [-760, 3030, -480, 6200], [-1700, 3560, -760, 4200]];
  const flat = (r) => r.p.some(([x, z]) => FLAT.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)), land = city.land.map((l) => l.p);
  const dry = ([x, z]) => land.some((p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
  let n = 0;
  for (const r of city.rail) if ((r.b || r.ly) && !r.p.every(inLoop) && flat(r) && r.p.every((b, i) => !i || [0, 0.25, 0.5, 0.75, 1].every((t) => dry([r.p[i - 1][0] + (b[0] - r.p[i - 1][0]) * t, r.p[i - 1][1] + (b[1] - r.p[i - 1][1]) * t])))) { delete r.b; delete r.ly; n++; }
  const low = grid(city.rail.filter((r) => !r.b && !r.p.every(inLoop) && flat(r)), (r) => r.p); // (the streets there pass under nothing now)
  for (const r of city.roads) if (r.u && !r.p.every(inLoop) && r.p.some((b, i) => i && [...low(Math.min(r.p[i - 1][0], b[0]), Math.min(r.p[i - 1][1], b[1]), Math.max(r.p[i - 1][0], b[0]), Math.max(r.p[i - 1][1], b[1]))].some(([c, d]) => cross(r.p[i - 1], b, c, d)))) delete r.u;
  // a bridge's layer counts only where it stands over another track; over a street the bridge itself says enough (beside
  // a switch at a bridge's end the layers would lift the two tracks over each other without end)
  let k = 0;
  const all = grid(city.rail.filter((r) => !r.b), (r) => r.p);
  for (const r of city.rail) if (r.ly && !r.p.every(inLoop) && !(r.b && r.p.some((b, i) => { if (!i) return false; const a = r.p[i - 1]; return [...all(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))].some(([c, d]) => cross(a, b, c, d)); }))) { delete r.ly; k++; }
  // two tracks that cross at the same level (a diamond) share a node there: one height, no bridge of one over the other
  let m = 0;
  const out = city.rail.filter((r) => r.p.every(inLoop)), T = city.rail.filter((r) => !r.p.every(inLoop)), bb = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
  const B = T.map((r) => bb(r.p)), cuts = T.map(() => []); // per track: [position along (segment + t), point]
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    if (B[i][0] > B[j][2] || B[j][0] > B[i][2] || B[i][1] > B[j][3] || B[j][1] > B[i][3] || !!T[i].b !== !!T[j].b || (T[i].ly || 0) !== (T[j].ly || 0)) continue;
    for (let a = 1; a < T[i].p.length; a++) for (let b = 1; b < T[j].p.length; b++) {
      const [p, q, u, v] = [T[i].p[a - 1], T[i].p[a], T[j].p[b - 1], T[j].p[b]], rx = q[0] - p[0], rz = q[1] - p[1], sx = v[0] - u[0], sz = v[1] - u[1], D = rx * sz - rz * sx;
      if (Math.abs(D) < 1e-9) continue;
      const t = ((u[0] - p[0]) * sz - (u[1] - p[1]) * sx) / D, w = ((u[0] - p[0]) * rz - (u[1] - p[1]) * rx) / D;
      if (t < 0 || t > 1 || w < 0 || w > 1) continue;
      const c = [r1(p[0] + rx * t), r1(p[1] + rz * t)]; cuts[i].push([a - 1 + t, c]); cuts[j].push([b - 1 + w, c]); m++;
    }
  }
  T.forEach((r, i) => {
    const c = cuts[i].sort((a, b) => a[0] - b[0]); let at = [r.p[0]], k = 0;
    const parts = [];
    for (const [s, q] of c) { for (; k + 1 <= s; ) { k++; if (dist(r.p[k], at.at(-1)) > 0.6) at.push(r.p[k]); } if (dist(q, r.p[0]) < 3 || dist(q, r.p.at(-1)) < 3 || dist(q, at[0]) < 1) continue; if (dist(q, at.at(-1)) < 0.6 && at.length > 1) at.pop(); at.push(q); parts.push(at); at = [[...q]]; }
    for (k++; k < r.p.length; k++) if (dist(r.p[k], at.at(-1)) > 0.6 || k === r.p.length - 1) at.push(r.p[k]);
    parts.push(at);
    parts.forEach((p, j) => { const o = { ...r, p: p.map((q) => [...q]) }; if (r.pt) { o.pt = [j ? 0 : r.pt[0], j < parts.length - 1 ? 0 : r.pt[1]]; if (!o.pt[0] && !o.pt[1]) delete o.pt; } if (o.p.length > 1) out.push(o); });
  });
  city.rail = out;
  console.log(`railways: ${n} bridge pieces laid on the ground, ${k} over streets only, ${m} level crossings of tracks joined`);
}

// ---------------------------------------------------------------- express lanes
{ // the Kennedy's reversible express lanes, one carriageway in the median, are not built (nor their ramps): the engine's
  // median barrier stands there, and the ramps between them and the lanes beside them climb at 10 to 40 %
  const ex = (r) => /^Kennedy Express Revers[ai]ble Lane$/.test(r.n || ''), at = new Set(), n0 = city.roads.length;
  for (const r of city.roads) if (ex(r)) for (const p of r.p) at.add(key(p));
  const main = new Set(city.roads.filter((r) => r.c === 'motorway' && !ex(r)).flatMap((r) => r.p.map(key)));
  city.roads = city.roads.filter((r) => !ex(r) && !(r.c === 'motorway_link' && [r.p[0], r.p.at(-1)].some((p) => at.has(key(p)) && !main.has(key(p)))));
  console.log(`express: ${n0 - city.roads.length} ways of the Kennedy's reversible lanes not built`);
}

// ---------------------------------------------------------------- yards
{
  const near = grid(city.rail.filter((r) => !r.e), (r) => r.p);
  const n0 = city.roads.length;
  city.roads = city.roads.filter((r) => {
    if (r.c !== 'service' || r.p.some(inLoop) && r.p.every(inLoop)) return true;
    const L = length(r.p), hit = new Set(); let on = 0;
    for (let i = 1; i < r.p.length; i++) {
      const [a, b] = [r.p[i - 1], r.p[i]], l = dist(a, b);
      const around = [...near(Math.min(a[0], b[0]) - 8, Math.min(a[1], b[1]) - 8, Math.max(a[0], b[0]) + 8, Math.max(a[1], b[1]) + 8)];
      if (!around.length) continue;
      for (const [c, d, t] of around) if (cross(a, b, c, d)) hit.add(t);
      for (let s = 1; s < l; s += 4) { const p = [a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l]; if (around.some(([c, d]) => segD(p, c, d) < 7)) on += Math.min(4, l - s); }
    }
    return !(on > 0.35 * L || hit.size >= 3 || (hit.size && on > 25));
  });
  console.log(`yards: ${n0 - city.roads.length} service roads on the tracks not built`);
}

// ---------------------------------------------------------------- ramps
{
  const free = /^(motorway|trunk_link)/, box = ([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  const near = grid(city.roads.filter((r) => free.test(r.c)), (r) => r.p), n0 = city.roads.length;
  const over = (r, g) => r.p.some((b, i) => i && [...g(...box([r.p[i - 1], b]))].some(([c, d, o]) => o !== r && cross(r.p[i - 1], b, c, d)));
  city.roads = city.roads.filter((r) => r.c !== 'service' || r.p.every(inLoop) || !over(r, near));
  const all = grid([...city.roads.filter((r) => !/^(footway|path|cycleway|steps|pedestrian|track)$/.test(r.c)), ...city.rail, ...city.el], (r) => r.p), water = city.land.map((l) => l.p);
  const wet = ([x, z]) => !water.some((p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
  let n = 0;
  for (const r of city.roads) if (r.b && /_link$/.test(r.c) && !r.p.every(inLoop) && !over(r, all) && !r.p.some(wet)) { delete r.b; delete r.g; delete r.ly; n++; }
  console.log(`ramps: ${n} with nothing under them on the ground, ${n0 - city.roads.length} service roads across an expressway not built`);
}

// ---------------------------------------------------------------- ramps off the middle of a street's deck
{
  const LINK = /^(motorway|trunk)_link$/, dr = (r) => !/^(footway|path|cycleway|steps|pedestrian|track|service)$/.test(r.c), at = new Map();
  for (const r of city.roads) if (dr(r)) for (const p of r.p) (at.get(key(p)) || at.set(key(p), new Set()).get(key(p))).add(r);
  const drop = new Set(), others = (p, r) => [...at.get(key(p))].filter((q) => q !== r && !drop.has(q));
  const ends = (r) => [r.p[0], r.p.at(-1)];
  for (const r of city.roads) {
    if (!LINK.test(r.c) || r.up) continue;
    if (ends(r).some((p) => { const o = others(p, r).filter((q) => !LINK.test(q.c)); return o.length && o.every((q) => q.b && !/^(motorway|trunk)/.test(q.c)); })) drop.add(r);
  }
  const loose = new Set(); // ends that led nowhere before stay as they are
  for (const r of city.roads) if (LINK.test(r.c)) for (const p of ends(r)) if ([...at.get(key(p))].length < 2) loose.add(key(p));
  for (let n = -1; n !== drop.size;) { n = drop.size; for (const r of city.roads) if (LINK.test(r.c) && !drop.has(r) && ends(r).some((p) => !loose.has(key(p)) && !others(p, r).length)) drop.add(r); }
  for (const r of drop) console.log(`  not built: ${r.c} ${r.p[0].map(Math.round)}>${r.p.at(-1).map(Math.round)}`);
  city.roads = city.roads.filter((r) => !drop.has(r));
  console.log(`ramps: ${drop.size} ways off the middle of a street's deck not built`);
}

// ---------------------------------------------------------------- Lake Shore Drive, the Circle interchange
{ // Lake Shore Drive: its northbound carriageway leaves the ground at Monroe Street where the southbound one lands, so the
  // two climb side by side; its ramps at Soldier Field stay on the
  // ground beside its bridge; Western Avenue 's southbound half is narrower under the railway at Kinzie Street
  const nb = city.roads.find((r) => /Lake Shore/.test(r.n || '') && !r.b && dist(r.p[0], [1032, 175]) < 2 && dist(r.p.at(-1), [1056, 27]) < 2);
  if (nb) {
    let i = nb.p.findIndex((p) => p[1] < 128); const [a, b] = [nb.p[i - 1], nb.p[i]], t = (128 - a[1]) / (b[1] - a[1]), c = [r1(a[0] + (b[0] - a[0]) * t), 128];
    if (dist(c, a) < 2) i--;
    const foot = [...nb.p.slice(0, i), c], cut = foot.length; city.roads.push({ ...nb, p: foot.map((p) => [...p]), down: 1, x: [0, cut - 1] });
    nb.p = [[...c], ...nb.p.slice(i)]; nb.x = [0, nb.p.length - 1];
  }
  for (const r of city.roads) if (r.n === 'North Western Avenue' && dist(r.p[0], [-4719, -689]) < 2) { if (r.o) r.p.splice(1, 1, [-4719.6, -683.1]); r.w = r.o ? 6.6 : 11; }
  // (north of Grand Avenue's bridge it is down again at Chicago Avenue)
  for (const r of city.roads) if (/^trunk/.test(r.c) && !r.b && r.up && [[1151, -1421], [1061, -1597], [1238, -1286]].some((q) => dist(r.p[0], q) < 2)) r.down = 1;
  for (const r of city.roads) if (/_link$/.test(r.c) && [[835, 1972], [848, 1952], [815, 1877]].some((q) => dist(r.p[0], q) < 2)) r.down = 1;
}
{ // a point of the southbound Dan Ryan's viaduct 5 cm off its line
  const r = city.roads.find((q) => /^Dan Ryan/.test(q.n || '') && dist(q.p[0], [-690, 4050]) < 2);
  if (r) { const k = r.p.findIndex((p) => dist(p, [-636, 4066.5]) < 2); if (k > 0) { r.p.splice(k, 1); if (r.x) r.x = r.x.filter((i) => i !== k).map((i) => (i > k ? i - 1 : i)); } }
}
{ // the northbound Dan Ryan's approach to the ramp over Harrison Street is part of that ramp's bridge; the ramp to the
  // westbound Eisenhower comes down 4 m further off the lanes' cutting; the two short bridges over the lanes round the
  // crossing keep their feet (keepDeck: the Eisenhower climbs from under Halsted Street to its bridge in 90 m)
  const a = city.roads.find((r) => r.c === 'motorway_link' && dist(r.p[0], [-1234, 1072]) < 2 && !r.b);
  if (a) Object.assign(a, { b: 1, ly: 3, g: [1, 0] });
  for (const r of city.roads) if (r.c === 'motorway_link') for (const p of r.p) if (dist(p, [-1655, 740]) < 2) p[1] = 736.5;
  for (const r of city.roads) if (r.n === EIS && r.b && dist(r.p[0], [-1346, 786]) < 3) r.keepDeck = 1;
}

// ---------------------------------------------------------------- decks side by side, tight bends on a grade
{ // two decks beside each other whose mapped widths overlap (they lie at different heights, so a wheel would step from one
  // to the other): each is as wide as the room between their middle lines. [first point, last point, what to set]
  const FIT = [
    [[-385, 4130], [-619, 4056], { l: 4, w: 14.8 }], [[-690, 4050], [-414, 4138], { l: 4, w: 14.8 }], [[-619, 4056], [-837, 3986], { w: 14.8, ly: 1 }], [[-842, 4001], [-690, 4050], { w: 14.8, ly: 1 }],
    [[-837, 3986], [-1102, 3844], { w: 14.8, ly: 2 }], [[-1103, 3867], [-842, 4001], { w: 14.8 }], [[-1102, 3844], [-1255, 3534], { l: 3, w: 13.2 }], [[-1167, 3710], [-1231, 3535], { l: 1, w: 6.6 }],
    [[1305, -1100], [1238, -1286], { l: 3, w: 13.4 }], [[1226, -1275], [1285, -1100], { l: 3, w: 13.6 }], [[1214, -1298], [1226, -1275], { l: 4, w: 14.4 }],
    [[-89, -4648], [103, -3831], { w: 14.8 }], [[-719, -6439], [-591, -6278], { w: 14.8 }], [[-731, -6458], [-719, -6439], { w: 14.8 }], [[-705, -6448], [-716, -6467], { w: 14.8 }], [[-585, -6298], [-705, -6448], { w: 14.8 }], [[-818, -6628], [-731, -6458], { w: 14.8 }], [[-716, -6467], [-810, -6654], { w: 14.8 }],
    [[1056, 27], [1112, -42], { l: 4, w: 14.4 }], [[1121, -77], [1012, 128], { l: 4, w: 14.4 }], [[1032, 128], [1056, 27], { l: 3, w: 13.2 }], [[1275, 3792], [1130, 3820], { w: 8 }],
    [[-2615, -2370], [-2620, -2295], { w: 16 }], [[-1667, -858], [-1542, -734], { w: 18.9 }], [[-1268, -8206], [-1330, -8420], { down: 1 }], [[-810, -6654], [-1040, -7220], { down: 1 }], [[-1250, -7844], [-836, -6674], { down: 1 }], [[-836, -6674], [-818, -6628], { w: 14.8 }], [[-1068, 784], [-1012, 782], { w: 15 }], [[264, -3403], [279, -3366], { ly: 1, l: 3, w: 12.4 }], [[289, -3381], [275, -3419], { ly: 1, l: 3, w: 12.4 }], [[275, -3419], [189, -3653], { l: 3, w: 12.4 }], [[330, -3056], [289, -3381], { l: 3, w: 12.4 }], [[181, -3628], [264, -3403], { l: 3, w: 12.4 }], [[279, -3366], [308, -3138], { l: 3, w: 12.4 }],
    [[-1506, 814], [-1312, 1084], { l: 1 }], [[-1295, 3186], [-1291, 3464], { l: 1, w: 6.6 }], [[-1295, 3186], [-1307, 3483], { l: 1 }],
    [[-1235, -8043], [-1268, -8206], { w: 16.4 }], [[-1233, -8022], [-1235, -8043], { w: 16.4 }], [[-1253, -8043], [-1251, -8022], { w: 16.4 }], [[-1329, -8341], [-1253, -8043], { w: 16.4 }],
    [[-1255, 3534], [-1255, 3228], { l: 1, w: 6 }], [[-1255, 3228], [-1185, 3055], { l: 1, w: 6.6 }], [[-1378, 4111], [-1153, 4029], { l: 1, w: 6.6 }], [[-1400, 4117], [-1378, 4111], { l: 1, w: 6.6 }], [[-1400, 4108], [-1378, 4101], { l: 1, w: 6.6 }], [[-1378, 4101], [-1276, 4058], { l: 1, w: 6.6 }], [[-1276, 4058], [-918, 4012], { l: 1, w: 6.6 }],
    [[-414, 4138], [-152, 4482], { l: 3, w: 11.2 }], [[333, -2992], [330, -3056], { l: 4, w: 16.6 }], [[-1231, 3535], [-1209, 2940], { l: 1, w: 7.4 }],
    [[-1881, -1104], [-1776, -1119], { w: 5.6 }],
  ];
  for (const [a, b, o] of FIT) { const w = city.roads.filter((r) => dist(r.p[0], a) < 2 && dist(r.p.at(-1), b) < 2); if (!w.length) console.log(`  no way ${a}>${b}`); for (const r of w) Object.assign(r, o); }
  // not built: Montrose Avenue's ramp on to the northbound drive (it would climb beside the carriageway it joins), a
  // garage's two spiral decks, a service bridge with no way on
  const DROP = [[[-1233, -7847], [-1211, -7928]], [[-1211, -7928], [-1199, -8034]], [[-1199, -8034], [-1268, -8206]], [[606, -1801], [589, -1800]], [[589, -1796], [606, -1797]], [[717, 3806], [717, 3771]], [[325, -3469], [302, -3435]], [[-34, 4542], [-73, 4376]], [[-2881, -3137], [-3005, -3343]], [[-4074, -4500], [-4230, -4650]], [[-4229, -4650], [-4294, -4701]], [[-695, -6464], [-810, -6654]]];
  city.roads = city.roads.filter((r) => !(/_link$|^service$/.test(r.c) && DROP.some(([a, b]) => dist(r.p[0], a) < 2 && dist(r.p.at(-1), b) < 2)));
  // a service drive whose bend is tighter than its own width
  for (const q of [[-3079.5, -6321.3], [-3328.8, 3463.8], [-1756.4, -1698], [-2258.9, -1569.2], [-2319.6, 2366.9], [-1346.4, 4003], [1049.1, 3930.3], [2630.6, 7189.6]]) city.roads = city.roads.filter((r) => r.c !== 'service' || length(r.p) > 160 || !r.p.some((p, i) => i && segD(q, r.p[i - 1], p) < 4));
  // 18th Street's two halves over the river, 4 m apart, are one bridge of two lanes
  { const at = (a, b) => city.roads.find((r) => /^West 18th/.test(r.n || '') && dist(r.p[0], a) < 2 && dist(r.p.at(-1), b) < 2);
    const gone = [at([-239, 2755], [-277, 2754]), at([-277, 2754], [-434, 2756]), at([-434, 2756], [-487, 2755])], keep = [at([-488, 2759], [-434, 2760]), at([-434, 2760], [-277, 2759]), at([-277, 2759], [-239, 2755])];
    if ([...gone, ...keep].every(Boolean)) { city.roads = city.roads.filter((r) => !gone.includes(r)); for (const r of keep) { delete r.o; r.w = 9.6; r.l = 2; } keep[0].p = [...keep[0].p, ...keep[1].p.slice(1), ...keep[2].p.slice(1)]; keep[0].g = [1, 1]; keep[0].x = [0, keep[0].p.length - 1]; city.roads = city.roads.filter((r) => r !== keep[1] && r !== keep[2]);
      // (and on to where its slope ends, past the river's east bank railway)
      for (const e of [[-213, 2755], [-191, 2754]]) { const q = city.roads.find((r) => r !== keep[0] && /^West 18th/.test(r.n || '') && !r.b && [r.p[0], r.p.at(-1)].some((p) => dist(p, keep[0].p.at(-1)) < 1) && [r.p[0], r.p.at(-1)].some((p) => dist(p, e) < 2)); if (!q) { console.log('  18th Street: no way on to', e); break; } const p = dist(q.p[0], e) < 2 ? q.p[0] : q.p.at(-1); keep[0].p.push([...p]); keep[0].x = [0, keep[0].p.length - 1]; city.roads = city.roads.filter((r) => r !== q); } const r = at([-487, 2755], [-509, 2755]); if (r) r.p[0] = [...keep[0].p[0]]; } else console.log('  no 18th Street'); }
  // the ramp to the southbound Dan Ryan stands 2.5 m further off its lanes south of 16th Street
  for (const r of city.roads) if (r.c === 'motorway_link' && dist(r.p[0], [-1167, 3710]) < 2 && dist(r.p.at(-1), [-1231, 3535]) < 2) { const a = r.p[0], b = r.p.at(-1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = []; r.p.forEach((p, i) => { if (i) { const o = r.p[i - 1], n = Math.ceil(dist(o, p) / 20); for (let k = 1; k < n; k++) q.push([o[0] + ((p[0] - o[0]) * k) / n, o[1] + ((p[1] - o[1]) * k) / n]); } q.push([...p]); }); const L = length(q); let s = 0; r.p = q.map((p, i) => { if (i) s += dist(q[i - 1], p); return i && i < q.length - 1 ? [r1(p[0] + 2.8 * Math.sin((Math.PI * s) / L) ** 0.5), r1(p[1] + 0.9 * Math.sin((Math.PI * s) / L) ** 0.5)] : p; }); delete r.x; }
  // the southbound Dan Ryan's local lanes leave the express lanes in the line of the carriageway they part from
  for (const r of city.roads) if (/Local/.test(r.n || '') && dist(r.p[0], [-414, 4138]) < 2) { while (r.p.length > 3 && dist(r.p[0], r.p[1]) < 11) r.p.splice(1, 1); r.p.splice(1, 0, [r1(r.p[0][0] + 5.7), r1(r.p[0][1] + 1.9)]); r.x = [...new Set([0, r.p.length - 1])]; }
  // at Belmont Avenue the northbound drive comes down as late as the southbound one beside it
  { const a = city.roads.find((r) => r.c === 'motorway' && dist(r.p.at(-1), [-810, -6654]) < 2), b = city.roads.find((r) => r.c === 'motorway' && dist(r.p[0], [-810, -6654]) < 2), d = a && b ? dist(b.p[0], b.p[1]) : 0;
    if (d > 45) { const c = [0, 1].map((k) => r1(b.p[0][k] + ((b.p[1][k] - b.p[0][k]) * 30) / d)); a.p.push(c); b.p[0] = [...c]; a.x = [...new Set([...(a.x || []).filter((k) => k < a.p.length - 2), a.p.length - 1])]; } else console.log('  no way on at Belmont', d); }
  // Paulina Street's bridge over the Eisenhower ends on the wall itself: 10 m on
  for (const r of city.roads) for (const p of r.p) if (dist(p, [-3268.3, 712]) < 1.5) { p[0] = -3268.7; p[1] = 700; }
  // the ramp up from 21st Street in an even curve
  for (const r of city.roads) if (r.c === 'motorway_link' && dist(r.p[0], [-1289.6, 3054.8]) < 1 && dist(r.p[1], [-1281.2, 3061.4]) < 1) r.p.splice(1, 3, [-1286.7, 3056.9], [-1284.1, 3059.4], [-1281.8, 3062.1], [-1279.8, 3065.1], [-1278, 3068.4], [-1276.5, 3072], [-1275.3, 3076], [-1274.5, 3080.3], [-1274.1, 3085], [-1274.3, 3091]);
  // three ways from one point put a ramp's gore or sign in the way between: the second ramp leaves the first m on
  for (const [at, first, second, m, l] of [[[-1779, 800], [-1376, 866], [-1506, 814], 70, 2], [[-1779, 800], [-1342, 882], [-1506, 814], 70, 2], [[-1295, 3186], [-1291, 3464], [-1307, 3483], 40, 1]]) {
    const of = (e) => city.roads.find((r) => /_link$/.test(r.c) && dist(r.p[0], at) < 2 && dist(r.p.at(-1), e) < 2), a = of(second), b = of(first);
    if (!a || !b) continue;
    let i = 1, s = 0; while (s + dist(b.p[i - 1], b.p[i]) < m) { s += dist(b.p[i - 1], b.p[i]); i++; }
    const t = (m - s) / dist(b.p[i - 1], b.p[i]), c = [r1(b.p[i - 1][0] + (b.p[i][0] - b.p[i - 1][0]) * t), r1(b.p[i - 1][1] + (b.p[i][1] - b.p[i - 1][1]) * t)];
    b.p.splice(i, 0, c); b.x = [...new Set([i, ...(b.x || []).map((k) => (k >= i ? k + 1 : k))])].sort((u, v) => u - v);
    const n = a.p.findIndex((p) => dist(p, at) > m + 25), last = (a.x || []).includes(a.p.length - 1); a.p = [[...c], ...a.p.slice(n)]; a.x = last ? [0, a.p.length - 1] : [0]; a.l = l;
    console.log(`  fork: ${second} leaves ${m} m on`);
  }
  // the northbound drive's climb from Monroe Street in one easy curve
  for (const r of city.roads) if (r.c === 'trunk' && dist(r.p[0], [1032, 128]) < 2 && dist(r.p.at(-1), [1056, 27]) < 2) {
    const L = length(r.p), n = Math.round(L / 5); let q = []; for (let k = 0, i = 1, s = 0; k <= n; k++) { const d = (L * k) / n; while (i < r.p.length - 1 && s + dist(r.p[i - 1], r.p[i]) < d) { s += dist(r.p[i - 1], r.p[i]); i++; } const t = Math.min(1, (d - s) / dist(r.p[i - 1], r.p[i])); q.push([r.p[i - 1][0] + (r.p[i][0] - r.p[i - 1][0]) * t, r.p[i - 1][1] + (r.p[i][1] - r.p[i - 1][1]) * t]); }
    for (let k = 0; k < 40; k++) q = q.map((p, i) => (i && i < n ? [(q[i - 1][0] + 2 * p[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * p[1] + q[i + 1][1]) / 4] : p));
    r.p = q.map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]); r.x = [0, n];
  }
  // a ramp that leaves or meets a street at a flat angle keeps to the ground until it is clear of it: [its end, m]
  for (const [q, m] of [[[1354, -1050], 34], [[-1167, 2754], 38], [[-1252, 2711], 34]]) for (const r of [...city.roads]) {
    if (!/_link$/.test(r.c)) continue;
    const e = dist(r.p[0], q) < 2 ? 0 : dist(r.p.at(-1), q) < 2 ? 1 : -1; if (e < 0) continue;
    if (length(r.p) < m + 20) { delete r.b; delete r.g; r.down = r.up = 1; continue; }
    const P = e ? [...r.p].reverse() : r.p; let i = 1, s = 0; while (s + dist(P[i - 1], P[i]) < m) { s += dist(P[i - 1], P[i]); i++; }
    const X = new Set((r.x || []).map((k) => key(r.p[k]))), foot = P.slice(0, i).map((p) => [...p]), rest = P.slice(i).map((p) => [...p]), t = (m - s) / dist(P[i - 1], P[i]), c = [r1(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t), r1(P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t)];
    foot.push(c); rest.unshift([...c]); if (e) { foot.reverse(); rest.reverse(); }
    const xs = (p) => p.flatMap((v, k) => (X.has(key(v)) ? [k] : [])), f = { ...r, p: foot, x: xs(foot), up: 1, down: 1 }; delete f.b; delete f.g; delete f.ly;
    r.p = rest; r.x = xs(rest); if (r.b) r.g = e ? [(r.g || [0, 0])[0], 1] : [1, (r.g || [0, 0])[1]]; city.roads.push(f);
  }
  // a ramp joins the drive 60 m on, where it is down on the ground (Grand Avenue's)
  for (const e of [[1238, -1286]]) {
    const r = city.roads.find((w) => /_link$/.test(w.c) && dist(w.p.at(-1), e) < 2), q = city.roads.find((w) => /^(motorway|trunk)$/.test(w.c) && dist(w.p[0], e) < 2);
    if (!r || !q) { console.log(`  no ramp at ${e}`); continue; }
    let i = 1, s = 0; while (i < q.p.length - 1 && s + dist(q.p[i - 1], q.p[i]) < 60) { s += dist(q.p[i - 1], q.p[i]); i++; }
    const d = dist(q.p[i - 1], q.p[i]), t = (60 - s) / d, c = [r1(q.p[i - 1][0] + (q.p[i][0] - q.p[i - 1][0]) * t), r1(q.p[i - 1][1] + (q.p[i][1] - q.p[i - 1][1]) * t)];
    const X = new Set((q.x || []).map((k) => key(q.p[k])));
    q.p.splice(i, 0, c); X.add(key(c)); q.x = q.p.flatMap((p, k) => (X.has(key(p)) ? [k] : []));
    while (r.p.length > 2 && dist(r.p.at(-2), r.p.at(-1)) < 25) r.p.splice(-2, 1);
    r.p[r.p.length - 1] = [...c]; r.x = [...(r.x || []).filter((k) => k < r.p.length - 1), r.p.length - 1]; r.down = q.down = 1;
  }
  for (const r of city.roads) if (r.c === 'trunk_link' && dist(r.p[0], [1322, -1068]) < 3) r.down = 1;
  // a corner of over 4 degrees on a bridge is rounded: on a grade the pieces either side of it part off the middle line
  let n = 0;
  for (let pass = 0; pass < 2; pass++) for (const r of city.roads) {
    if (!/^(motorway|trunk)/.test(r.c) || !(r.b || r.up) || r.p.every(inLoop)) continue;
    const X = new Set(r.x || []), p = [], x = [];
    r.p.forEach((q, i) => {
      const a = r.p[i - 1], b = r.p[i + 1];
      if (X.has(i)) x.push(p.length);
      if (!a || !b || X.has(i)) { p.push(q); return; }
      const la = dist(a, q), lb = dist(q, b), t = Math.abs(Math.atan2((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]), (q[0] - a[0]) * (b[0] - q[0]) + (q[1] - a[1]) * (b[1] - q[1])));
      if (t < 0.03 || t > 0.6 || Math.min(la, lb) < 3) { p.push(q); return; }
      const c = Math.min(la, lb, 40) / 4; n++;
      p.push([r1(q[0] + ((a[0] - q[0]) * c) / la), r1(q[1] + ((a[1] - q[1]) * c) / la)], [r1(q[0] + ((b[0] - q[0]) * c) / lb), r1(q[1] + ((b[1] - q[1]) * c) / lb)]);
    });
    r.p = p; if (x.length) r.x = x;
  }
  console.log(`decks: ${n} corners on bridges rounded`);
}

// ---------------------------------------------------------------- ramps on the ground beside a raised carriageway
{ // where a carriageway comes down to the ground beside its ramp over 100 m or more, the ramp stands ROOM m off it as soon
  // as they part: room for a rail or edge posts between them (against the deck's side there was neither)
  const W = (r) => (r.w || Math.max(1, r.l || 1) * 3.7 + (/_link$/.test(r.c) ? (r.l > 1 ? 3.6 : 4.5) : 4.4)) / 2, ROOM = 5;
  const main = grid(city.roads.filter((r) => /^(motorway|trunk)$/.test(r.c)), (r) => r.p), at = [[1690, 4600], [857, 2100], [1092, 2841], [1173, 2894], [1300, -1190], [1041, 2551], [-2307, -1515]];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let n = 0;
  for (const q0 of at) {
    let r = null, rd = 14; for (const w of city.roads) if (/_link$/.test(w.c) && !w.b) w.p.forEach((p, i) => { if (i) { const d = segD(q0, w.p[i - 1], p); if (d < rd) { rd = d; r = w; } } });
    if (!r) { console.log(`  no ramp at ${q0}`); continue; }
    const X = new Set((r.x || []).map((k) => key(r.p[k]))), Q = [r.p[0]], S = [0], L = length(r.p);
    for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], m = Math.ceil(dist(a, b) / 14); for (let k = 1; k <= m; k++) { const c = k === m ? b : [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]; S.push(S.at(-1) + dist(Q.at(-1), c)); Q.push(c); } }
    const out = Q.map((q, i) => {
      if (!i || i === Q.length - 1 || X.has(key(q))) return q;
      const u = [Q[i + 1][0] - Q[i - 1][0], Q[i + 1][1] - Q[i - 1][1]], ul = Math.hypot(...u); let best = null;
      for (const [a, b, m] of main(q[0] - 30, q[1] - 30, q[0] + 30, q[1] + 30)) {
        const v = [b[0] - a[0], b[1] - a[1]], vl = Math.hypot(...v); if ((u[0] * v[0] + u[1] * v[1]) / (ul * vl) < 0.9) continue;
        const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * v[0] + (q[1] - a[1]) * v[1]) / (vl * vl))), c = [a[0] + v[0] * t, a[1] + v[1] * t], d = dist(c, q), g = d - W(r) - W(m); if (d > 0.5 && (!best || g < best[0])) best = [g, c, d];
      }
      const want = ROOM * smooth(6, 50, S[i]) * smooth(6, 50, L - S[i]);
      if (!best || best[0] >= want) return q;
      const k = (want - best[0]) / best[2]; return [r1(q[0] - (best[1][0] - q[0]) * k), r1(q[1] - (best[1][1] - q[1]) * k)];
    });
    r.p = out; r.x = out.flatMap((q, k) => (X.has(key(q)) ? [k] : [])); if (!r.x.length) delete r.x; n++;
  }
  console.log(`ramps: ${n} moved clear of the raised carriageway beside them`);
}

// ---------------------------------------------------------------- viaducts
{
  const main = (r) => /^motorway(_link)?$/.test(r.c), at = new Map();
  for (const r of city.roads) if (main(r)) for (const p of [r.p[0], r.p.at(-1)]) (at.get(key(p)) || at.set(key(p), []).get(key(p))).push(r);
  const over = grid(city.roads.filter((r) => r.b && !/^(motorway|trunk)/.test(r.c)), (r) => r.p);
  let n = 0; const gone = new Set();
  for (const r of city.roads.filter((q) => main(q) && q.b && !q.p.every(inLoop) && !q.v)) {
    if (gone.has(r)) continue;
    for (const end of [1, 0]) for (let left = (TAKE.find(([x, z]) => dist(r.p[end ? r.p.length - 1 : 0], [x, z]) < 2) || [0, 0, EXT])[2]; left > 5;) { // (on through short ways)
      const p = r.p[end ? r.p.length - 1 : 0], q = (at.get(key(p)) || []).find((w) => w !== r && !w.b && !w.down && w.c === r.c && w.n === r.n && key(end ? w.p[0] : w.p.at(-1)) === key(p));
      const o = (at.get(key(p)) || []).find((w) => w !== r && w.b && w.c === r.c && w.n === r.n && w.l === r.l && (w.ly || 1) === (r.ly || 1) && key(end ? w.p[0] : w.p.at(-1)) === key(p));
      if (o && !o.p.every(inLoop) && at.get(key(p)).length === 2) { // the next span of the same viaduct: one bridge
        const m = r.p.length, add = o.p.map((b) => [...b]), X = new Set(r.x || []);
        if (end) { r.p = [...r.p, ...add.slice(1)]; for (const k of o.x || []) if (k) X.add(m - 1 + k); r.x = [...X]; } else { r.p = [...add.slice(0, -1), ...r.p]; r.x = [...[...X].map((k) => k + add.length - 1), ...(o.x || []).filter((k) => k < add.length - 1)]; }
        r.x = [...new Set(r.x)].sort((a, b) => a - b); if (!r.x.length) delete r.x;
        if (r.g || o.g) r.g = end ? [(r.g || [0, 0])[0], (o.g || [0, 0])[1]] : [(o.g || [0, 0])[0], (r.g || [0, 0])[1]];
        city.roads.splice(city.roads.indexOf(o), 1); o.v = 1; gone.add(o); at.set(key(p), []); const far = key(end ? o.p.at(-1) : o.p[0]); at.set(far, (at.get(far) || []).map((w) => (w === o ? r : w)));
        continue;
      }
      if (!q || q.p.every(inLoop) || (at.get(key(p)) || []).length !== 2) break;
      // the first `left` m of q from p, or all of it when little would be left
      const Q = end ? q.p : [...q.p].reverse(), whole = length(Q) < left + 40;
      let k = Q.length - 1, cut = null;
      if (!whole) for (let i = 1, s = 0; i < Q.length; i++) { const l = dist(Q[i - 1], Q[i]); if (s + l >= left) { const t = (left - s) / l; cut = [r1(Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * t), r1(Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t)]; k = i; if (dist(cut, Q[i]) < 3) { cut = [...Q[i]]; k = i + 1; } else if (dist(cut, Q[i - 1]) < 3) { cut = [...Q[i - 1]]; k = i - 1; } break; } s += l; }
      const part = whole ? Q : [...Q.slice(0, k), cut];
      // a street that crosses over the expressway there, or within HOLD m, keeps it down
      const ahead = []; for (let i = 0, s = 0; i < Q.length && s < HOLD; i++) { if (i) s += dist(Q[i - 1], Q[i]); ahead.push(Q[i]); }
      if (left >= EXT / 2 && ahead.some((b, i) => i && [...over(Math.min(ahead[i - 1][0], b[0]) - 20, Math.min(ahead[i - 1][1], b[1]) - 20, Math.max(ahead[i - 1][0], b[0]) + 20, Math.max(ahead[i - 1][1], b[1]) + 20)].some(([c, d]) => cross(ahead[i - 1], b, c, d)))) break;
      const m = r.p.length, X = new Set(r.x || []), qx = new Set((q.x || []).map((j) => (end ? j : q.p.length - 1 - j)));
      const ext = part.slice(1).map((b) => [...b]), ex = ext.map((_, i) => qx.has(i + 1) && (whole || i < ext.length - 1));
      if (end) { r.p.push(...ext); ex.forEach((v, i) => v && X.add(m + i)); r.x = [...X]; } else { r.p.unshift(...ext.reverse()); const h = ext.length; r.x = [...X].map((j) => j + h); ex.forEach((v, i) => v && r.x.push(h - 1 - i)); }
      r.x = [...new Set(r.x)].sort((a, b) => a - b); if (!r.x.length) delete r.x;
      if (whole) { city.roads.splice(city.roads.indexOf(q), 1); at.set(key(p), []); const far = key(Q.at(-1)); at.set(far, (at.get(far) || []).map((w) => (w === q ? r : w))); }
      else {
        const rest = [cut, ...Q.slice(dist(cut, Q[k]) < 0.05 ? k + 1 : k)].map((b) => [...b]), xs = [...qx].filter((j) => j >= k).map((j) => j - (Q.length - rest.length));
        q.p = end ? rest : rest.reverse(); q.x = (end ? xs : xs.map((j) => rest.length - 1 - j)).filter((j) => j >= 0).sort((a, b) => a - b); if (!q.x.length) delete q.x;
      }
      left -= length(part); n++;
    }
    r.v = 1; // (its approaches taken in)
  }
  console.log(`viaducts: ${n} approaches taken into their bridges`);
}

// ---------------------------------------------------------------- the feet of the ramps' bridges
{
  const L = (r) => r.c === 'motorway_link' || r.c === 'trunk_link', feet = new Set();
  for (const r of city.roads) if (L(r) && r.b && !r.up) for (const p of [r.p[0], r.p.at(-1)]) feet.add(key(p));
  // (two of the Kennedy's exits, whose cutting would reach under the street they end on)
  for (const r of city.roads) if (L(r)) for (const p of [r.p[0], r.p.at(-1)]) if ([[-1286, -76], [-1377, 363], [-122, 7391]].some((q) => dist(p, q) < 2)) feet.add(key(p));
  const add = [], foot0 = FOOT; let n = 0;
  for (const r of city.roads) {
    if (!L(r) || r.b || r.up) continue;
    for (const end of [0, 1]) {
      const p = r.p[end ? r.p.length - 1 : 0];
      if (!feet.has(key(p))) continue;
      n++;
      const FOOT = dist(p, [-122, 7391]) < 2 ? 66 : foot0; // (one that runs beside Wentworth Avenue)
      if (length(r.p) < FOOT + 24) { r.up = r.down = 1; break; }
      const P = end ? [...r.p].reverse() : r.p; let i = 1, s = 0;
      while (s + dist(P[i - 1], P[i]) < FOOT) { s += dist(P[i - 1], P[i]); i++; }
      const t = (FOOT - s) / dist(P[i - 1], P[i]); let cut = [r1(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t), r1(P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t)];
      if (dist(cut, P[i]) < 2 && i < P.length - 1) { cut = [...P[i]]; i++; }
      const foot = [...P.slice(0, i), cut].map((q) => [...q]).filter((q, k, a) => !k || dist(q, a[k - 1]) > 0.6), rest = [cut, ...P.slice(i)].map((q) => [...q]).filter((q, k, a) => !k || dist(q, a[k - 1]) > 0.6);
      const X = new Set((r.x || []).map((k) => key(r.p[k]))), xs = (a) => a.flatMap((q, k) => (X.has(key(q)) ? [k] : []));
      if (end) { foot.reverse(); rest.reverse(); }
      const f = { ...r, p: foot, up: 1, down: 1, x: xs(foot) }; if (!f.x.length) delete f.x;
      add.push(f); r.down = 1; r.p = rest; r.x = xs(rest); if (!r.x.length) delete r.x;
    }
  }
  city.roads.push(...add);
  console.log(`feet: ${n} ramps come up to the street before their bridge over an expressway`);
}
// ---------------------------------------------------------------- station houses
{ // a low building across a street's bridge over an expressway (the "L" stations in the median): the bridge would have to
  // climb over its roof
  const deck = grid(city.roads.filter((r) => r.b && !/^(motorway|trunk|service)/.test(r.c) && !r.p.every(inLoop)), (r) => r.p), free = grid(city.roads.filter((r) => r.c === 'motorway'), (r) => r.p), n0 = city.buildings.length;
  city.buildings = city.buildings.filter((b) => {
    if (b.h > 14 || inLoop(b.p[0])) return true;
    const x0 = Math.min(...b.p.map((q) => q[0])), x1 = Math.max(...b.p.map((q) => q[0])), z0 = Math.min(...b.p.map((q) => q[1])), z1 = Math.max(...b.p.map((q) => q[1]));
    if (![...free(x0 - 40, z0 - 40, x1 + 40, z1 + 40)].some(([c, d]) => segD([(x0 + x1) / 2, (z0 + z1) / 2], c, d) < 40)) return true;
    return ![...deck(x0, z0, x1, z1)].some(([c, d]) => b.p.some((q, i) => cross(q, b.p[(i + 1) % b.p.length], c, d)));
  });
  console.log(`stations: ${n0 - city.buildings.length} low buildings across a street's bridge left out`);
}

// ---------------------------------------------------------------- streets under a viaduct, repeated points
{
  // a street the map cuts in two under an expressway's bridge is one way there (an end under the deck reads as a street
  // that meets it, and holds the bridge down)
  const main = grid(city.roads.filter((r) => r.c === 'motorway' && r.b && !r.p.every(inLoop)), (r) => r.p), at = new Map();
  const dr = (r) => !/^(footway|path|cycleway|steps|pedestrian|track)$/.test(r.c);
  for (const r of city.roads) if (dr(r)) for (const p of r.p) (at.get(key(p)) || at.set(key(p), new Set()).get(key(p))).add(r);
  let n = 0;
  for (const r of [...city.roads]) {
    if (!/^(primary|secondary|tertiary|residential|unclassified)$/.test(r.c) || r.b || !city.roads.includes(r)) continue;
    const p = r.p.at(-1), o = [...(at.get(key(p)) || [])].filter((q) => q !== r);
    if (o.length !== 1 || o[0].b || o[0].c !== r.c || o[0].n !== r.n || (o[0].o || 0) !== (r.o || 0) || key(o[0].p[0]) !== key(p) || !city.roads.includes(o[0])) continue;
    if (![...main(p[0] - 14, p[1] - 14, p[0] + 14, p[1] + 14)].some(([a, b]) => segD(p, a, b) < 14)) continue;
    const q = o[0], m = r.p.length - 1;
    q.p = [...r.p, ...q.p.slice(1)]; q.x = [...(r.x || []).filter((k) => k < m), ...(q.x || []).filter((k) => k > 0).map((k) => k + m)]; if (!q.x.length) delete q.x;
    if ((r.l || 0) > (q.l || 0)) q.l = r.l;
    delete q.w; city.roads.splice(city.roads.indexOf(r), 1); n++;
    for (const v of r.p) { const t = at.get(key(v)); t.delete(r); t.add(q); }
  }
  // points under 0.5 m apart, and a way that goes back over itself
  let k = 0;
  city.roads = city.roads.filter((r) => {
    if (r.p.every(inLoop)) return true;
    const X = new Set((r.x || []).map((i) => key(r.p[i]))), p = r.p.filter((q, i) => !i || dist(q, r.p[i - 1]) >= 0.6 || (i === r.p.length - 1));
    if (p.length > 2 && dist(p.at(-1), p.at(-2)) < 0.6) p.splice(-2, 1);
    if (p.length !== r.p.length) { r.p = p; r.x = p.flatMap((q, i) => (X.has(key(q)) ? [i] : [])); if (!r.x.length) delete r.x; k++; }
    return length(r.p) >= 0.6;
  });
  const seen = new Set(), n0 = city.roads.length;
  city.roads = city.roads.filter((r) => { if (r.p.length !== 2 || r.p.every(inLoop)) return true; const a = [key(r.p[0]), key(r.p[1])].sort().join('|'); if (seen.has(a)) return false; seen.add(a); return true; });
  console.log(`streets: ${n} pieces joined under a viaduct; ${k} ways lost a repeated point, ${n0 - city.roads.length} a double`);
}
city.land = city.land.filter((l) => l.p.length > 2);
for (const r of city.roads) delete r.v; // (this tool's own mark)
fs.writeFileSync(file, JSON.stringify(city));
