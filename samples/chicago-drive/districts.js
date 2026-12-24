// The districts round the Loop, made to look like themselves before the world is built (main.js map.prepare): the Loop's
// box is left as it is.
//   - walls: OpenStreetMap names a wall for one building in 250 here. The small ones without a name of their own are
//     mostly brick two-flats, courtyard buildings and corner shops, some greystones: each gets one by its place (the
//     same on every load), more brick to the west and the south; Fulton Market's and the river's warehouses are brick
//   - street trees: a tree every 18 m or so on both sides of the streets with a walk, elms' spacing; none downtown
//   - park trees: loose groves on the parks' grass along the lake and in the districts, open lawns between them
//   - Chinatown's gate over Wentworth Avenue is a building of the map's: taken out for the real thing (gate.js)
// Everything in the bake frame (x east, z south).
//   prepareChicago(map, flag) -> map   ?notrees: only the map's own trees
import { roadStyle } from '@vibe/engine/world';

const LOOP = [-800, -1100, 1500, 1750];
export const inLoop = (x, z) => x > LOOP[0] && x < LOOP[2] && z > LOOP[1] && z < LOOP[3];
const NORTH_SIDE_TOWERS = (x, z) => z < -1100 && z > -3300 && x > -900; // River North, the Gold Coast: as mixed as the Loop
const WAREHOUSES = [[-2500, -900, -1300, 100], [-2300, 2900, -1300, 3500], [-2600, -3000, -1500, -1200]]; // Fulton Market, the South Branch, Goose Island

/** 0..1 from a place, the same on every load. */
const roll = (x, z, k = 0) => { let h = (Math.round(x * 10) * 374761393 + Math.round(z * 10) * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/** Smooth noise of cells s m wide, 0..1. */
const patch = (x, z, s) => { const i = Math.floor(x / s), k = Math.floor(z / s), u = x / s - i, v = z / s - k, f = (t) => t * t * (3 - 2 * t), r = (a, b) => roll(a, b, 7), a = r(i, k) + (r(i + 1, k) - r(i, k)) * f(u), b = r(i, k + 1) + (r(i + 1, k + 1) - r(i, k + 1)) * f(u); return a + (b - a) * f(v); };
const areaOf = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a) / 2; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

function walls(map) {
  let brick = 0, stone = 0;
  for (const b of map.buildings) {
    const [x, z] = b.p[0];
    if (b.m || b.h > 24 || inLoop(x, z) || /^(garage|garages|roof|carport|shed|parking|hangar|stadium)$/.test(b.t || '')) continue;
    const works = WAREHOUSES.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1), old = NORTH_SIDE_TOWERS(x, z) ? 0.45 : works ? 0.85 : 0.78, r = roll(x, z);
    // rows go together: half of the choice is the block's
    const q = 0.5 * r + 0.5 * patch(x, z, 90);
    if (r > old && !works) continue;
    if (!works && b.h < 16 && q > 0.62) { b.m = 'limestone'; stone++; } else { b.m = 'brick'; brick++; }
  }
  return { brick, stone };
}

function trees(map) {
  const T = map.trees || (map.trees = []), n0 = T.length, key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`, deg = new Map();
  for (const r of map.roads) for (const p of r.p) deg.set(key(p), (deg.get(key(p)) || 0) + 1);
  // the streets, a tree near one already there left out
  const near = new Set(), cell = (x, z) => `${Math.round(x / 7)},${Math.round(z / 7)}`;
  for (const [x, z] of T) near.add(cell(x, z));
  for (const r of map.roads) {
    if (r.b || !/^(secondary|tertiary|residential|unclassified|living_street)$/.test(r.c)) continue;
    const st = roadStyle(r); if (st.minor || st.sidewalk < 2) continue;
    const step = r.c === 'residential' ? 17 : 24;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 8 || (inLoop(ax, az) && inLoop(bx, bz))) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, j0 = deg.get(key(r.p[i])) > 1 ? 14 : 4, j1 = deg.get(key(r.p[i + 1])) > 1 ? 14 : 4;
      for (const side of [-1, 1]) for (let s = j0 + roll(ax, az, side) * step * 0.6; s < L - j1; s += step * (0.75 + 0.5 * roll(ax + s, az, 3 + side))) {
        if (roll(ax + dx * s, az + dz * s, 11 + side) < 0.22) continue; // a gap: a stump, a driveway
        const off = st.hw + 1.1, x = +(ax + dx * s - dz * off * side).toFixed(1), z = +(az + dz * s + dx * off * side).toFixed(1), k = cell(x, z);
        if (near.has(k) || Math.hypot(x + 192, z - 3328) < 22) continue; near.add(k); T.push([x, z]); // (none before the gate)
      }
    }
  }
  const street = T.length - n0;
  // the parks: groves where the noise is high, single trees elsewhere
  for (const p of map.parks) {
    if (!/^(park|wood|forest|scrub|recreation_ground|nature_reserve)$/.test(p.k || '') || inLoop(...p.p[0]) || areaOf(p.p) < 1500) continue;
    const xs = p.p.map((q) => q[0]), zs = p.p.map((q) => q[1]), D = /^(wood|forest|scrub)$/.test(p.k) ? 9 : 13;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += D) for (let z = Math.min(...zs); z < Math.max(...zs); z += D) {
      const px = +(x + (roll(x, z, 1) - 0.5) * D).toFixed(1), pz = +(z + (roll(x, z, 2) - 0.5) * D).toFixed(1), g = patch(px, pz, 70);
      if (roll(x, z, 4) > (D < 10 ? 0.8 : g > 0.55 ? 0.62 : 0.07) || !inside(px, pz, p.p) || (p.hl || []).some((h) => inside(px, pz, h))) continue;
      const k = cell(px, pz); if (near.has(k)) continue; near.add(k); T.push([px, pz]);
    }
  }
  return { street, park: T.length - n0 - street };
}

export function prepareChicago(map, flag = () => false) {
  const w = walls(map), t = flag('notrees') ? null : trees(map);
  // the L's stations are built with it (el.js): the map's canopies over the same platforms are left out
  const P = (map.platforms || []).filter((p) => p.m === 'subway' && !inLoop(...p.p[0])).map((p) => { const x = p.p.map((q) => q[0]), z = p.p.map((q) => q[1]); return [Math.min(...x) - 4, Math.min(...z) - 4, Math.max(...x) + 4, Math.max(...z) + 4]; });
  const canopy = (b) => { if (b.t !== 'roof') return false; let x = 0, z = 0; for (const q of b.p) { x += q[0] / b.p.length; z += q[1] / b.p.length; } return P.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1); };
  map.buildings = map.buildings.filter((b) => !(b.t === 'gate' && b.n === 'Chinatown Gate') && !canopy(b));
  console.info('[chicago] districts: walls', w, 'trees', t);
  return map;
}
