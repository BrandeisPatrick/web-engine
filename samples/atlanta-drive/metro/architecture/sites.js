// Atlanta's residential kit is laid out in the map's original metre frame.
// Resolve the front before MapWorld rebases the city to the selected start.
// A tile can then be evicted and rebuilt with exactly the same plan.
import { roadStyle } from '@vibe/engine/world';
import { clamp, hash } from '../../../shared/architecture/layout.js';
import { TONES } from '../../../shared/architecture/palettes.js';
import { regionalHome } from './regions.js';

const tile = 72;
const bin = (x, z) => Math.floor(x / tile) * 65536 + Math.floor(z / tile);
// The ways a house can face.
export const faced = r => !r.b && !r.filler && /^(residential|unclassified|living_street|road|tertiary|secondary|primary|trunk)$/.test(r.c);
export function streets(roads) {
  const index = new Map();
  for (const r of roads) {
    if (!faced(r)) continue;
    const st = roadStyle(r);
    for (let i = 1; i < r.p.length; i++) {
      const [x, z] = r.p[i - 1],
        [u, v] = r.p[i];
      const len = Math.hypot(u - x, v - z);
      if (len < 0.25) continue;
      const s = { x, z, dx: (u - x) / len, dz: (v - z) / len, len, hw: st.hw, walk: st.sidewalk || 0 };
      for (let a = Math.floor(Math.min(x, u) / tile); a <= Math.floor(Math.max(x, u) / tile); a++)
        for (let b = Math.floor(Math.min(z, v) / tile); b <= Math.floor(Math.max(z, v) / tile); b++) {
          const key = a * 65536 + b;
          let slots = index.get(key);
          if (!slots) index.set(key, (slots = []));
          slots.push(s);
        }
    }
  }
  return (x, z) => {
    let closest,
      reach = tile * tile,
      px,
      pz;
    const key = bin(x, z);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const candidates = index.get(key + a * 65536 + b);
        if (!candidates) continue;
        for (const s of candidates) {
          const t = clamp((x - s.x) * s.dx + (z - s.z) * s.dz, 0, s.len);
          const u = s.x + t * s.dx,
            v = s.z + t * s.dz;
          const q = (x - u) ** 2 + (z - v) ** 2;
          if (q < reach) {
            reach = q;
            px = u;
            pz = v;
            closest = s;
          }
        }
      }
    return closest && { s: closest, px, pz, dist: Math.sqrt(reach) };
  };
}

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

export function prepareArchitecture(map) {
  const nearest = streets(map.roads);
  const sites = [];
  for (const b of map.buildings) {
    const hall =
      b.college || (b.t === 'university' && b.p?.length && Math.hypot(b.p[0][0] - 4860, b.p[0][1] + 2840) < 715);
    if (!hall && !/^(house|detached|terrace|semidetached_house|bungalow)$/.test(b.t)) continue;
    if (!b.p || b.hl?.length || b.mh > 0 || b.lod || b.h > (hall ? 34 : 13.5)) continue;
    const m = rectangle(b.p);
    if (!m || (!hall && (m.w * m.d > 480 || Math.max(m.w, m.d) > 31))) continue;
    const street = nearest(m.x, m.z);
    if (b.college) {
      const { yaw, w, d } = b.college;
      m.nx = Math.sin(yaw);
      m.nz = Math.cos(yaw);
      m.w = w;
      m.d = d;
    } else faceHome(m, street);
    m.seed = hash(Math.round(m.x * 10), Math.round(m.z * 10));
    m.campus = !!hall;
    if (hall) {
      m.form = b.college?.form ?? (m.w < 18 ? 2 : m.seed % 3);
      m.tone = 0;
    } else {
      const { form, tone } = regionalHome(m, b.h);
      m.form = form;
      m.tone = tone;
    }
    m.sign = m.seed & 0x400 ? 1 : -1;
    m.setback = 0;
    m.skew = 0;
    if (street && !b.college) {
      const { s, dist, px, pz } = street,
        dot = Math.abs(m.nz * s.dx - m.nx * s.dz);
      const u = m.nx * (px - m.x) + m.nz * (pz - m.z);
      if (dot > 0.75 && dist < 52 && u > dist * 0.81) {
        m.setback = Math.max(0, (dist - s.hw - s.walk + 0.12) / dot - m.d * 0.5);
        m.skew = (s.dx * m.nx + s.dz * m.nz) / (s.dx * m.nz - s.dz * m.nx);
      }
    }
    b.atl = m;
    b.garden = true;
    sites.push(m);
  }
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
