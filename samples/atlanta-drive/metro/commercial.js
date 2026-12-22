// The street kit supplies the shop glass, painted awnings, tenant artwork,
// planters and parked cars. Every record is an exposed wall with a measured
// apron. Nothing here needs another model or texture download.
import { shop } from '../../shared/street/shops.js';
import { flowerBox } from '../../shared/street/fixtures.js';
import { tenants } from './districts.js';
import { outline } from './architecture/plots.js';

const brands = Object.keys(tenants);
const cell = (x, z) => Math.floor(x / 64) * 65536 + Math.floor(z / 64);

function front([x, z, angle, count, span, depth, seed]) {
  const yaw = -angle * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  const width = count * span;
  return { x, z, angle, yaw, count, span, depth, seed, width, at,
    covers(px, pz, r) {
      const u = (px - x) * c - (pz - z) * s, v = (px - x) * s + (pz - z) * c;
      return Math.abs(u) < width * .5 + r && v > -.4 - r && v < depth + r;
    } };
}

// Also called by the headless map checks, without the detail renderer.
export function paveShops(map, rows) {
  for (const row of rows) {
    const { width, depth, angle, seed, yaw, at } = front(row), walk = Math.min(4.2, depth);
    map.plazas.push({ p: outline(...at(0, walk / 2), width, walk, angle) });
    if (depth > walk) {
      const n = Math.floor(width / 3), gap = width / n, cars = [];
      for (let i = 0; i < n; i++) {
        if ((i + seed) % 3 === 1) continue;
        const dir = (seed + i) % 3 ? 1 : -1;
        cars.push([...at((i + .5) * gap - width / 2, 7.2), dir * Math.sin(yaw), dir * Math.cos(yaw)]);
      }
      map.parking.push({ p: outline(...at(0, (depth + walk) / 2), width, depth - walk, angle), cars });
    }
  }
}

export function commercialFronts(rows) {
  const fronts = rows.map(front), bins = new Map();
  for (const f of fronts) {
    // The longest shop apron is 27 m wide. Include adjacent cells so a
    // reservation test at the corner is one lookup, also on a tile reload.
    for (let dx = -64; dx <= 64; dx += 64) for (let dz = -64; dz <= 64; dz += 64) {
      const k = cell(f.x + dx, f.z + dz);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(f);
    }
  }
  return {
    covers: (x, z, r = 0) => bins.get(cell(x, z))?.some(f => f.covers(x, z, r)),
    build(models, { offset, colliders, world }, lights) {
      for (const { at, yaw, count, span, depth, seed, width } of fronts) {
        const solid = (u, v, r, height) => {
          const [a,b] = at(u,v), x = a - offset.x, z = b - offset.z;
          const g = models.ground(a, b);
          colliders.add(x-r, g-.3, x+r, g+height, z-r, z+r, 1);
        };
        for (let k = 0; k < count; k++) {
          const u = (k + .5) * span - width * .5, [x,z] = at(u, .14);
          const kind = brands[(seed + k) % brands.length], [id, color] = tenants[kind];
          const g = models.put(`commercial-${span}-${kind}`, x, .086, z, yaw,
            b => { b.plinth(span - .12); shop(b, span - .12, id, kind, color); }, [180, 65, 29], span);
          if (world.clustered) {
            const [px,pz] = at(u, 2.05);
            lights.push({ x:px-offset.x, z:pz-offset.z, y:g+2.81, range:5.4, power:15 });
          }
        }
        for (let u = .6 - width / 2; u < width / 2; u += 1) solid(u, .6, .6, 3.7);
        if (depth < 4) continue;
        for (const dir of [-1,1]) {
          const u = dir * (width / 2 - 1.22), [x,z] = at(u, 3.32);
          models.put('metro-box', x, .088, z, yaw, b => flowerBox(b), [114, 72, 23]);
          for (const d of [-.62,0,.62]) solid(u+d, 3.32, .43, 1.1);
        }
        if (depth < 10) continue;
        // These one-row lots are too shallow for a two-sided parking aisle.
        // Align the painted dividers with the cars in paveShops.
        const [x,z] = at(0, 7.2), n = Math.floor(width / 3);
        models.put('bay-lines-' + width, x, .060, z, yaw, b => {
          for (let i = 1; i < n; i++) b.box(width * (i/n - .5), 0, 0, .09, .012, 5.45, 0xeee9d7, 't');
          b.box(0, .06, -2.96, width, .15, .12, 0xc5bca8);
        }, [88, 40, 20]);
      }
    },
  };
}
