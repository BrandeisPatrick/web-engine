// A synthetic long map for measuring what a map's length costs the engine (tools/checks/long-map.mjs,
// samples/dev/long-map.html): a city.json (MapData.js contract, bake frame: x east, z south) of one freeway `km` long
// running north, three lanes each way, with a diamond interchange every 2 to 3 km (the cross street on a bridge, four
// ramps meeting it at signals, a small grid of local streets either side), two rows of buildings along both sides of
// the whole freeway, woods on its verges and vacant land under them. Deterministic: the same `km` and `angle` give the
// same map. A v2 map whose outline (`charted`) is its strip, 1.44 km wide. `angle` (degrees) turns the whole map about
// its centre, so the bounding box grows as an arm at an angle would while the outline keeps its area. `starts[0]` is
// the drive's start: the northbound carriageway's left lane near the south end, heading north.
//   import { longMap } from '../../test/fixtures/long-map.mjs'; const map = longMap({ km: 20 });
//   node test/fixtures/long-map.mjs <km> [angle] > map.json      (any tool that reads a city.json: npm run map:check)
const X0 = 10;          // m: each carriageway's centre line from the median's
const SPACING = [2000, 2500, 3000];
const W = 720;          // m: the map's half width

export function longMap({ km = 20, angle = 0 } = {}) {
  let s = 12345 + Math.round(km * 1000); // a seeded LCG: the same buildings every time
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const half = km * 500, roads = [], buildings = [], trees = [], signals = [], uses = [], xs = [];
  for (let z = half - 1000, i = 0; z > -half + 1000; z -= SPACING[i++ % 3]) xs.push(z);
  const road = (p, c, o) => roads.push({ p, c, x: p.map((_, i) => i), ...o });
  // the freeway, split at every ramp node: northbound (traffic to -z) at +X0, southbound at -X0, ramps on the right
  for (const d of [1, -1]) {
    const nodes = [half, ...xs.flatMap((z) => [z + 450, z - 450]), -half].sort((a, b) => d * (b - a)), last = nodes.length - 2;
    for (let i = 0; i <= last; i++) road([[d * X0, nodes[i]], [d * X0, nodes[i + 1]]], 'motorway', { l: 3, o: 1, n: `Long Freeway ${d > 0 ? 'North' : 'South'}`, x: i === 0 ? [1] : i === last ? [0] : [0, 1] });
  }
  xs.forEach((zi, k) => {
    const n = `Exit ${k + 1}`;
    for (const sd of [1, -1]) { // sd: east (+1) or west (-1) of the freeway
      // ramps: off before the interchange, on after it, as the carriageway on this side runs (east: north)
      const ramp = [[sd * X0, zi + sd * 450], [sd * 24, zi + sd * 340], [sd * 48, zi + sd * 230], [sd * 85, zi + sd * 120], [sd * 120, zi + sd * 40], [sd * 140, zi]];
      road(ramp, 'motorway_link', { l: 1, o: 1 });
      road(ramp.map(([x, z]) => [x, 2 * zi - z]).reverse(), 'motorway_link', { l: 1, o: 1 });
      signals.push([sd * 140, zi]);
      // the cross street on the ground beyond the bridge, and the local streets (two north-south, two east-west)
      road([[sd * 110, zi], [sd * 140, zi], [sd * 260, zi], [sd * 450, zi], [sd * 600, zi]], 'secondary', { l: 4, n: `${n} Road`, x: [0, 1, 2, 3] });
      for (const x of [260, 450]) road([[sd * x, zi - 320], [sd * x, zi], [sd * x, zi + 320]], 'residential', { n: `${n} ${x === 260 ? 'Inner' : 'Outer'} ${sd > 0 ? 'East' : 'West'} Street` });
      for (const z of [-320, 320]) road([[sd * 260, zi + z], [sd * 450, zi + z]], 'residential', { n: `${n} ${z < 0 ? 'North' : 'South'} ${sd > 0 ? 'East' : 'West'} Lane` });
    }
    road([[-110, zi], [110, zi]], 'secondary', { l: 4, n: `${n} Road`, b: 1, ly: 1, g: [1, 1] });
  });
  // two rows of buildings each side (between the ramps and the inner street, between the two streets), clear of the
  // east-west streets; woods on the freeway's verges away from the interchanges
  const nearStreet = (z0, z1) => xs.some((zi) => [zi - 320, zi, zi + 320].some((z) => z1 > z - 14 && z0 < z + 14));
  const kinds = ['commercial', 'retail', 'office', 'apartments', 'yes'];
  for (const sd of [1, -1]) {
    for (const [xc, xw] of [[205, 30], [355, 50]]) {
      for (let z = -half + 20; z < half - 60;) {
        const w = xw * (0.55 + 0.45 * rnd()), d = 18 + 16 * rnd(), x = sd * (xc + (rnd() - 0.5) * 8);
        if (!nearStreet(z, z + d)) buildings.push({ p: [[x - w / 2, z], [x + w / 2, z], [x + w / 2, z + d], [x - w / 2, z + d]], h: Math.round(6 + 40 * rnd() ** 2), t: kinds[Math.floor(rnd() * kinds.length)] });
        z += d + 12 + 20 * rnd();
      }
    }
    uses.push({ p: [[sd * 24, -half], [sd * 168, -half], [sd * 168, half], [sd * 24, half]], k: 'vacant' });
    for (let z = -half + 10; z < half - 10; z += 14) if (!xs.some((zi) => Math.abs(z - zi) < 520)) trees.push([sd * (X0 + 15 + 16 * rnd()), z]);
  }
  const map = { v: 2, source: 'synthetic', comment: `Synthetic long map, ${km} km (test/fixtures/long-map.mjs)`, center: { lat: 33.7606, lon: -84.3905 },
    size: 2 * W, outer: 2 * half + 6000, bounds: { minX: -W, maxX: W, minZ: -half, maxZ: half }, charted: [[[-W, -half], [-W, half], [W, half], [W, -half]]],
    buildings, roads, uses, trees, signals, starts: [{ name: 'South end', x: X0 - 4.6, z: half - 250, h: 0 }] };
  if (angle) turn(map, angle);
  return map;
}

/** Turn every point of the map about the bake centre by `deg` (degrees, counter-clockwise seen from above) and fit its bounds. */
function turn(map, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const t = (p) => { const x = p[0], z = p[1]; p[0] = Math.round((x * c + z * s) * 10) / 10; p[1] = Math.round((z * c - x * s) * 10) / 10; };
  const B = map.bounds;
  for (const p of [[B.minX, B.minZ], [B.maxX, B.minZ], [B.maxX, B.maxZ], [B.minX, B.maxZ]]) { t(p); b.minX = Math.min(b.minX, p[0]); b.maxX = Math.max(b.maxX, p[0]); b.minZ = Math.min(b.minZ, p[1]); b.maxZ = Math.max(b.maxZ, p[1]); }
  for (const o of [...map.buildings, ...map.roads, ...map.uses, ...map.charted.map((p) => ({ p }))]) o.p.forEach(t);
  map.trees.forEach(t); map.signals.forEach(t);
  for (const st of map.starts) { const p = [st.x, st.z]; t(p); [st.x, st.z] = p; st.h += a; }
  map.bounds = b; map.outer = Math.ceil(Math.max(b.maxX - b.minX, b.maxZ - b.minZ)) + 6000;
}

if (globalThis.process && import.meta.url === `file://${process.argv[1]}`) process.stdout.write(JSON.stringify(longMap({ km: +(process.argv[2] || 20), angle: +(process.argv[3] || 0) })));
