// Atlanta's residential kit is laid out in the map's original metre frame.
// Resolve the front before MapWorld rebases the city to the selected start.
// A tile can then be evicted and rebuilt with exactly the same plan.
import { faced, facedStreets as streets } from '@vibe/engine/world';
import { clamp, hash } from '../../../shared/architecture/layout.js';
import { TONES } from '../../../shared/architecture/palettes.js';
import { residencePlan } from '../../../shared/architecture/residences.js';
import { gardenPaths } from '../../../shared/architecture/gardens.js';
import { regionalHome } from './regions.js';
import { GARAGE, GARDEN, REMOTE, lotOf, addWings, sideRoom } from './homes.js';

export { faced, streets };

// Pick the long axis even on the older, stepped footprints in town. Avoid
// filling a courtyard or the empty half of an L-shaped building with a box.
function rectangle(ring) {
  let dx,
    dz,
    longest = 0,
    area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i],
      [u, v] = ring[(i + 1) % ring.length];
    const l = Math.hypot(x - u, z - v);
    if (l > longest) {
      dx = (u - x) / l;
      dz = (v - z) / l;
      longest = l;
    }
    area += x * v - u * z;
  }
  if (longest < 1) return;
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const [x, z] of ring) {
    const u = dx * x + dz * z,
      v = dx * z - dz * x;
    x0 = Math.min(x0, u);
    x1 = Math.max(x1, u);
    z0 = Math.min(z0, v);
    z1 = Math.max(z1, v);
  }
  const w = x1 - x0,
    d = z1 - z0,
    coverage = Math.abs(area) / (2 * w * d);
  if (Math.min(w, d) < 4.4 || coverage < 0.81) return;
  const u = (x0 + x1) * 0.5,
    v = (z0 + z1) * 0.5,
    k = Math.sqrt(Math.min(1, coverage));
  return { x: u * dx - v * dz, z: u * dz + v * dx, w: w * k, d: d * k, nx: -dz, nz: dx };
}

export function faceHome(m, street) {
  if (!street) return;
  const u = street.px - m.x,
    v = street.pz - m.z;
  if (Math.abs(u * m.nz - v * m.nx) > Math.abs(u * m.nx + v * m.nz)) {
    [m.nx, m.nz] = [m.nz, -m.nx];
    [m.w, m.d] = [m.d, m.w];
  }
  if (m.nx * u + m.nz * v < 0) {
    m.nx *= -1;
    m.nz *= -1;
  }
}

/** Metres from the front wall to the walk of this street, and its slant. False if the front does not look at it. */
function walkUp(m, street) {
  if (!street) return false;
  const { s, dist, px, pz } = street,
    dot = Math.abs(m.nz * s.dx - m.nx * s.dz),
    u = m.nx * (px - m.x) + m.nz * (pz - m.z);
  if (dot <= 0.75 || dist >= 52 || u <= dist * 0.81) return false;
  m.setback = Math.max(0, (dist - s.hw - s.walk + 0.12) / dot - m.d * 0.5);
  m.skew = (s.dx * m.nx + s.dz * m.nz) / (s.dx * m.nz - s.dz * m.nx);
  return true;
}

/**
 * The side of a house that looks at a second street, or at the only one: { turn: 1 right, 2 back, 3 left, room: metres to
 * the sidewalk }. shared/architecture/walls.js seen() dresses it like the front.
 */
function sideStreet(m, nearest) {
  let best;
  for (const turn of [1, 2, 3]) {
    const [nx, nz] = turn === 2 ? [-m.nx, -m.nz] : turn === 1 ? [m.nz, -m.nx] : [-m.nz, m.nx],
      half = (turn % 2 ? m.w : m.d) / 2,
      q = nearest(m.x + nx * (half + 8), m.z + nz * (half + 8));
    if (!q) continue;
    const u = q.px - m.x,
      v = q.pz - m.z,
      out = u * nx + v * nz,
      room = out - half - q.s.hw - q.s.walk;
    if (out < half || room > 16 || Math.abs(nx * q.s.dz - nz * q.s.dx) < 0.7) continue;
    if (Math.abs(u * nz - v * nx) < (turn % 2 ? m.d : m.w) / 2 + 3 && !(best?.room < room)) best = { turn, room };
  }
  return best;
}

/** A tree or two in each garden without a house, behind the hedge along its walk, where none stands yet. */
function orchards(hedges, trees) {
  const cell = 16,
    key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell),
    taken = new Set();
  for (const [x, z] of trees) taken.add(key(x, z));
  for (const { atl: m } of hedges) {
    const seed = hash(Math.round(m.x * 10), Math.round(m.z * 10)),
      side = seed & 128 ? -1 : 1;
    for (const [u, v, kind] of [
      [side * m.w * 0.27, -4.5 - (seed % 7) * 0.2, 'garden'],
      seed & 0x300 ? [] : [-side * m.w * 0.24, -8.5, seed & 0x400 ? 'park' : 'wood'],
    ]) {
      if (!kind) continue;
      const x = m.x + u * m.nz + v * m.nx,
        z = m.z - u * m.nx + v * m.nz;
      if (taken.has(key(x, z))) continue;
      taken.add(key(x, z));
      trees.push([x, z, kind]);
    }
  }
}

export function prepareArchitecture(map) {
  const nearest = streets(map.roads);
  const sites = [];
  for (const b of map.buildings) {
    const hall =
      b.college || (b.t === 'university' && b.p?.length && Math.hypot(b.p[0][0] - 4860, b.p[0][1] + 2840) < 715);
    const shed = b.home && b.t === 'garage',
      plot = b.t === GARDEN;
    if (!hall && !shed && !plot && !/^(house|detached|terrace|semidetached_house|bungalow)$/.test(b.t)) continue;
    if (!b.p || b.hl?.length || b.mh > 0 || b.lod || b.h > (hall ? 34 : 13.5)) continue;
    const m = b.home ? lotOf(b.home.row) : rectangle(b.p);
    if (!m || (!hall && !plot && (m.w * m.d > 480 || Math.max(m.w, m.d) > 31))) continue;
    const street = nearest(m.x, m.z);
    if (b.college) {
      const { yaw, w, d } = b.college;
      m.nx = Math.sin(yaw);
      m.nz = Math.cos(yaw);
      m.w = w;
      m.d = d;
    } else if (!b.home?.front && !plot) faceHome(m, street);
    m.seed = hash(Math.round(m.x * 10), Math.round(m.z * 10));
    m.campus = !!hall;
    if (b.home) addWings(m, b.home.row, b.home.wings);
    if (shed || plot) {
      m.form = GARAGE;
      m.tone = regionalHome(m, 6).tone;
    } else if (hall) {
      m.form = b.college?.form ?? (m.w < 18 ? 2 : m.seed % 3);
      m.tone = 0;
    } else {
      const { form, tone } = regionalHome(m, b.h, !!b.home);
      m.form = form;
      m.tone = tone;
    }
    m.sign = m.seed & 0x400 ? 1 : -1;
    m.setback = 0;
    m.skew = 0;
    if (!b.college && !shed && !plot && !walkUp(m, street) && b.home?.front) {
      // A corner house: the nearest street is the one beside it. The one before its door, then.
      const out = m.d / 2 + 14,
        s = nearest(m.x + m.nx * out, m.z + m.nz * out)?.s;
      if (s) {
        const t = (m.x - s.x) * s.dx + (m.z - s.z) * s.dz,
          px = s.x + t * s.dx,
          pz = s.z + t * s.dz;
        if (t > -6 && t < s.len + 6) walkUp(m, { s, px, pz, dist: Math.hypot(px - m.x, pz - m.z) });
      }
    }
    // A house in the middle of a block, on a street the map does not have, is only seen from afar: residences.js.
    if (b.home && !shed && !plot) {
      if (!m.setback && (!street || street.dist > 58)) m.setback = REMOTE;
      else m.flank = sideStreet(m, nearest);
    }
    b.atl = m;
    b.garden = true;
    if (!shed && !plot) sites.push(m);
  }
  sideRoom(map, residencePlan, gardenPaths);
  if (map.buildings.some(b => b.gone)) map.buildings = map.buildings.filter(b => !b.gone);
  if (map.trees) orchards(map.buildings.filter(b => b.t === GARDEN), map.trees);
  return sites;
}

// Group oaks behind houses and smaller trees at the garden edges. The tree
// builder checks these hints against the road, building and water rasters.
// What grows round a house: [one lot in so many, kind behind the house, the same
// in front of it]. A wood tree is mostly pine and a garden tree is a crape
// myrtle, dogwood or magnolia. Few lots get both. Atlanta's houses stand under
// tall trees, and from the street most of them show over the roofs.
const yards = {
  city: [4, 'park', 0, ''],
  painted: [4, 'park', 9, 'garden'],
  bungalow: [3, 'park', 9, 'garden'],
  cottage: [3, 'park', 12, 'park'],
  garden: [3, 'park', 7, 'garden'],
  estate: [2, 'wood', 2, 'garden'],
  suburb: [2, 'wood', 6, 'garden'],
  postwar: [2, 'wood', 9, 'park'],
  modern: [12, 'garden', 5, 'garden'],
};

export function plantGardens(map, sites) {
  for (const m of sites) {
    const { seed, w, d, x, z, nx, nz, setback } = m;
    if (setback < 0 && seed & 3) continue;
    const east = x > 3450 && x < 5570 && z > -3340 && z < -845;
    const put = (u, v, kind) => map.trees.push([x + u * nz + v * nx, z - u * nx + v * nz, kind]);
    const side = seed & 128 ? -1 : 1;
    const rear = -d / 2 - 4.3 - (seed % 59) * 0.12;
    if (!east) {
      if (setback < 3) continue;
      const [back, tree, front, flower] = yards[m.campus ? 'city' : TONES[m.tone]];
      if (seed % back === 1) put(side * (w * 0.41 + 2.3), rear, tree);
      if (front && setback > 4.6 && (seed >>> 9) % front === 1) put(side * (w / 2 + 2.1), d / 2 + Math.min(4.4, setback * 0.5), flower);
      continue;
    }
    put(side * (w * 0.41 + 2.3), rear, 'park');
    put(-side * (w * 0.48 + 3.8), rear - 2.4, 'wood');
    if (seed % 3) put(((seed % 19) - 9) * 1.16, rear - 7.6, 'park');
    if (setback > 5.8) {
      put(side * (w / 2 + 3.96), d * 0.5 + Math.min(4.6, setback * 0.42), 'garden');
      if (setback > 9 && seed % 4) put(-side * (w / 2 + 4.2), d * 0.5 + 1.7, 'park');
    } else put(side * (w / 2 + 4.8), -d * 0.21, 'garden');
  }
}
