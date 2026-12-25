// What grows along the streets of a city that wears a plant sheet (Vegetation.js species 'subtropical' and 'north'), by rule:
//   pits          under half the street trees that stand in a sidewalk (the open pits, not the grates: Ground.js treePits
//                 draws by the same hash): a few low plants or grasses round the trunk
//   foundations   beside a building's walls where the ground at their foot is lawn and a street is near: runs of clipped
//                 hedge or of flowering shrubs, with gaps for doors and paths
//   parks         inside a park's edge along a street: hedge runs or beds of shrubs and grasses, open where a path is
//   banks         tall grass along a pond's or a river's edge where the bank is grass
//   roadsides     tall grass in clumps on the rough ground past a freeway's or a trunk road's edge
// Every choice is a hash of its place, so a load gives the same city and nothing else's random draws change.
//   placePlanting({ raster, net, grassAt, isLand, buildings, parks, trees, free?, max? }) -> [[x, z, kind, scale, yaw, tile, height, lift], ...]
//   grassAt(x, z): 'mown', 'rough' or null (Verge.js); trees: Props' placements; free(x, z): a game's own say
import { RBIT } from './RoadNetwork.js';
import { pointInPoly, ringBounds } from './geom.js';

const hash = (a, b, k = 0) => { let h = Math.imul(Math.round(a * 10), 0x27d4eb2d) ^ Math.imul(Math.round(b * 10), 0x165667b1) ^ Math.imul(k + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
/** The most plants a map gets (some 30 bytes each once placed). A map that wants more has fewer buildings planted, evenly over it, and no roadsides. */
export const MAX_PLANTING = 140000;

/** (x, z) => whether a map's plaza lies there: pavers the raster does not know. @param {Array<{ p: number[][], hl?: number[][][] }>} plazas */
export function pavedAt(plazas = []) {
  const L = plazas.filter((q) => q && q.p && q.p.length > 2).map((q) => ({ q, b: ringBounds(q.p) }));
  return (x, z) => L.some(({ q, b }) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && pointInPoly(x, z, q.p, q.hl));
}

export function placePlanting({ raster, net = null, grassAt, waters = [], paved = () => false, planters = [], isLand = () => true, buildings = [], parks = [], trees = [], free = () => true, max = MAX_PLANTING }) {
  const out = [], STREET = RBIT.ROAD | RBIT.SERVICE | RBIT.SIDEWALK, SOLID = STREET | RBIT.BUILDING | RBIT.WATER;
  if (!raster) return out;
  const put = (...p) => { if (out.length < max) out.push(p); };
  const clear = (x, z, r = 0.3) => !raster.any(x, z, r, SOLID) && isLand(x, z) && free(x, z) && !paved(x, z);
  // ---- the sidewalks' planters: a shrub or grasses in the box (y: its rim)
  for (const [x, z, y] of planters) { const q = hash(x, z), k = q < 0.75 ? 'clump' : 'tuft'; put(x, z, k, 0.8, q * 40, q < 0.4 ? 1 : 0, 0.62, y); }
  // ---- tree pits
  for (const t of trees) {
    if (t.kind !== 'street' || !t.ctx || t.ctx.dx === undefined) continue;
    const g = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453, v = raster.get(t.x, t.z);
    if (g - Math.floor(g) < 0.5 || !(v & RBIT.SIDEWALK) || v & (RBIT.ROAD | RBIT.SERVICE | RBIT.BUILDING) || !free(t.x, t.z)) continue;
    const { dx, dz } = t.ctx, kind = hash(t.x, t.z), n = 4;
    if (kind < 0.25) continue; // (bare soil)
    for (let i = 0; i < n; i++) {
      const u = (i < 2 ? -1 : 1) * (0.42 + 0.12 * hash(t.x, t.z, i + 2)), w = (i % 2 ? -1 : 1) * 0.24, s = 0.3 + 0.12 * hash(t.x, t.z, i + 9);
      put(t.x + dx * u - dz * w, t.z + dz * u + dx * w, kind < 0.6 ? 'tuft' : 'clump', s * (kind < 0.6 ? 1.25 : 1.15), hash(t.x, t.z, i + 20) * 6.28, kind < 0.6 ? 0 : kind < 0.8 ? 1 : 0, s * 1.1);
    }
  }
  // ---- a run of plants from a to b (metres apart L along u), each spot tested; pick: hash in 0..1
  const run = (ax, az, ux, uz, L, pick, at) => {
    const yaw = Math.atan2(-uz, ux);
    if (pick < 0.55) { // clipped hedge
      const h = 0.62 + 0.5 * ((pick * 13.7) % 1);
      for (let s = 0.6; s + 0.6 <= L; s += 1.2) { const x = ax + ux * s, z = az + uz * s; if (at(x, z)) put(x, z, 'hedge', 0.8 + 0.25 * h, yaw, 0, h); }
    } else for (let s = 0.5; s <= L; s += pick < 0.85 ? 1.0 : 0.8) {
      const x = ax + ux * s + uz * (hash(ax, az, s) - 0.5) * 0.3, z = az + uz * s - ux * (hash(ax, az, s) - 0.5) * 0.3, r = hash(x, z);
      if (at(x, z)) put(x, z, pick < 0.85 ? 'clump' : 'tuft', 0.75 + 0.4 * r, r * 40, pick < 0.7 ? 0 : 1, 0.7 + 0.45 * hash(x, z, 1));
    }
  };
  const area2 = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a; };
  /** Runs along a ring's edges, `off` m to its outer side (off < 0: inside it); near(x, z): is a street there. */
  const along = (p, off, long, share, at, near, kind = null) => {
    const sg = area2(p) > 0 ? 1 : -1;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[j], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 4)) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz * sg, nz = -ux * sg, side = hash(a[0], b[1], 3);
      for (let s = 0.8 + side; s < L - 2.5;) {
        const x = a[0] + ux * s, z = a[1] + uz * s, len = Math.min(L - s - 0.8, long * (0.5 + hash(x, z, 4)));
        if (hash(x, z, 5) < share && near(x + ux * len / 2 + nx * 6, z + uz * len / 2 + nz * 6)) run(x + nx * off, z + nz * off, ux, uz, len, kind ?? hash(a[0], a[1], 6) * 0.7 + hash(x, z, 7) * 0.3, at);
        s += len + 1.8 + 2.4 * hash(x, z, 8);
      }
    }
  };
  // ---- parks' street edges
  for (const pk of parks) {
    if (!pk || !pk.p || pk.p.length < 3 || /wood|forest|scrub|grass|pitch/.test(pk.k || '')) continue;
    if (hash(pk.p[0][0], pk.p[0][1], 11) < 0.35) continue; // (some parks keep an open edge)
    along(pk.p, -1.3, 11, 0.6, (x, z) => clear(x, z, 0.5), (x, z) => raster.any(x, z, 4, STREET));
  }
  // ---- ponds, lakes and rivers with a grassed bank: tall grass in clumps along the water
  for (const w of waters) if (w && w.p && w.p.length > 2) along(w.p, 1.1, 7, 0.6, (x, z) => (grassAt(x, z) || raster.get(x, z) & RBIT.PARK) && !raster.any(x, z, 0.3, STREET | RBIT.BUILDING) && free(x, z) && !paved(x, z), () => true, 0.9);
  // ---- the buildings' feet, a sixteenth of them at a time, each from all over the map (a large map runs out of plants)
  for (let part = 0; part < 16 && out.length < max; part++) for (const b of buildings) {
    if (!b || !b.p || !b.p.length || (hash(b.p[0][0], b.p[0][1], 13) * 16 | 0) !== part) continue;
    if (b.p.length < 3 || b.h < 2.5) continue;
    const c = b.p[0]; if (hash(c[0], c[1], 12) < 0.4) continue;
    if (!grassNear(b.p)) continue;
    along(b.p, 0.95, 6, 0.72, (x, z) => grassAt(x, z) === 'mown' && !raster.any(x, z, 0.2, SOLID) && isLand(x, z) && free(x, z), (x, z) => raster.any(x, z, 14, STREET));
  }
  function grassNear(p) { const sg = area2(p) > 0 ? 1 : -1; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (L > 4 && grassAt((a[0] + b[0]) / 2 + (b[1] - a[1]) / L * sg * 1.2, (a[1] + b[1]) / 2 - (b[0] - a[0]) / L * sg * 1.2) === 'mown') return true; } return false; }
  // ---- the freeways' rough edges
  for (const R of net && out.length < max ? net.list : []) {
    const st = R.st; if (!st || R.bridge || !/motorway|trunk/.test(st.base || '')) continue;
    for (let i = 0; i + 1 < R.pts.length; i++) {
      const a = R.pts[i], b = R.pts[i + 1], ax = a.x ?? a[0], az = a.z ?? a[1], bx = b.x ?? b[0], bz = b.z ?? b[1], L = Math.hypot(bx - ax, bz - az); if (!(L > 1)) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let s = 0; s < L; s += 2.2) for (const sd of [-1, 1]) {
        const q = hash(ax + ux * s, az + uz * s, sd + 30); if (q < 0.45) continue;
        const o = st.hw + 2.6 + 5 * ((q * 17.3) % 1), x = ax + ux * s - uz * o * sd, z = az + uz * s + ux * o * sd;
        if (grassAt(x, z) && clear(x, z, 0.8)) put(x, z, 'tuft', 0.8 + q * 0.7, q * 50, 0, 0.6 + q * 0.6);
      }
    }
  }
  return out;
}
