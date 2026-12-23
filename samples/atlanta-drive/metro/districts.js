// A few recognisable blocks along the OSM roads. This reuses the ordinary
// buildings, parking bays, shops, park fixtures and foliage already in the game.
import { shop } from '../../shared/street/shops.js';
import { lampPier, rail } from '../../shared/street/park.js';
import { fountain } from '../../shared/street/fountain.js';
import { bench, flowerBox } from '../../shared/street/fixtures.js';
import { onStreet, paving, planters, stops } from './streets.js';

// Centre on road, direction along the kerb, bank (+1 on the right), setback
// to front wall, width, purpose. Block coordinates are in the Atlanta map frame.
const rows = [
  [4654.69, -6793.04, 0.73, -0.68, -1, 42, 84, 'plaza'], // Buford Highway
  [4794.75, -6918.62, 0.75, -0.66, 1, 39, 72, 'market'],
  [5659.6, -8372.2, 0.8, -0.6, 1, 41, 72, 'plaza'], // Doraville
  [6133.93, -1194.16, 0.986, 0.167, -1, 17.5, 52, 'main'], // Decatur
  [10650, -3013, 0.99, -0.15, -1, 17.5, 45, 'main'], // Stone Mountain Village
  [4851, -2640, -0.49, -0.872, -1, 31, 63, 'college'], // Emory
  [4844, -2653, -0.49, -0.872, 1, 39, 74, 'college'],
  [568.08, -9821, 0.01, -1, 1, 40, 33, 'civic'], // City Springs
  // The same 15 m bays in different sequences on the shopping streets. (North Highland, Euclid and Inman Park's
  // corner of Edgewood are modelled building by building: tools/blender/landmarks/atlanta_streets.py, their ground in streets.js.)
  [2238.79, 701.64, 1, -0.009, -1, 15.4, 45, 'corner'], // Edgewood
  [2238.79, 701.64, 1, -0.009, 1, 15.4, 45, 'village'],
  [4345.53, 2146.86, 0.964, -0.268, -1, 13.6, 45, 'main'], // Glenwood
  [241.18, 2814.51, 0.01, -1, 1, 13.6, 45, 'corner'], // Summerhill
  [-1861.05, 2056.26, 0.746, -0.666, -1, 14.8, 45, 'village'], // Peters
  [-901.91, -3407.48, -0.954, 0.3, 1, 16.2, 45, 'main'], // 17th
  [-2544.43, -2569.63, 0.622, 0.783, -1, 16.1, 45, 'corner'], // West Marietta
].map(([px, pz, tx, tz, side, setback, width, kind]) => {
  const yaw = Math.atan2(side * tz, -side * tx);
  const c = Math.cos(yaw), s = Math.sin(yaw), x = px - s * setback, z = pz - c * setback;
  const at = (u, d) => [x + u * c + d * s, z - u * s + d * c];
  const box = (u, d, w, h) => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => at(u + i * w / 2, d + j * h / 2));
  const shops = kind !== 'college' && kind !== 'civic';
  const front = shops && width === 45 ? 4.1 : setback - (kind === 'plaza' || kind === 'market' ? 14.2 : 11);
  return { x, z, c, s, yaw, at, box, kind, shops, width, front };
});

export function onBlock(x, z, r = 0, shopsOnly = false) {
  if (onStreet(x, z, r, shopsOnly)) return true;
  for (const b of rows) {
    if (shopsOnly && !b.shops) continue;
    const u = x - b.x, v = z - b.z;
    if (Math.abs(u) + Math.abs(v) > 110 + 2 * r) continue;
    const d = u * b.s + v * b.c;
    if (d > -26 - r && d < b.front + r && Math.abs(u * b.c - v * b.s) < b.width / 2 + 2 + r) return true;
  }
  return false;
}

export function dressBlocks(map) {
  for (const p of paving) map.plazas.push({ p });
  for (const [x, z] of planters) map.trees.push([x, z]);
  for (const { kind, at, box, shops, width, front, yaw } of rows) {
    if (shops) {
      map.buildings.push({ p: box(0, -8.5, width, 17), t: 'retail',
        h: kind === 'main' ? 9.4 : kind === 'corner' ? 12.6 : 5.2, m: 'brick' });
      if (front > 16) {
        const depth = front - 4;
        map.parking.push({ p: box(0, 4 + depth / 2, width + 2, depth), a: [[at(4 - width / 2, front / 2 + 2), at(width / 2 - 4, front / 2 + 2)]] });
      }
      map.plazas.push({ p: box(0, 2.05, width + 0.1, 4.08) });
    } else {
      const campus = kind === 'college';
      // Each Emory hall has a recessed centre and two taller end pavilions.
      // Keep their envelopes disjoint so neither the windows nor the roofs fight.
      if (campus) {
        map.buildings.push({ p: box(0,-10,width-28,20), h: 14, m: 'limestone', t: 'university',
          college: { yaw, w: width-28, d: 20, form: width===63 ? 0 : 1 } });
      } else map.buildings.push({ p: box(0, -10, width, 20), h: 20, m: 'glass', t: 'public' });
      for (const sign of [-1, 1]) {
        const x = (width / 2 - 7) * sign;
        if (campus) {
          map.buildings.push({ p: box(x,-8.6,14,22.8), h: 16.6, m: 'limestone', t: 'university',
            college: { yaw, w: 14, d: 22.8, form: 2 } });
        } else map.buildings.push({ p: box(x, 2.6, 14, 5.2), h: 18, m: 'limestone', t: 'public' });
        for (let i = 0; i < 5; i++) map.trees.push(at((width / 2 - 3.5 - 4.5 * i) * sign, front - 5.5));
      }
      map.plazas.push({ p: box(0, front / 2, campus ? 5 : width - 8, front) });
      if (!campus) (map.pads ||= []).push({ p: box(0, front / 2 - 1, width, front - 2), blend: 10 }); // (its fountain needs level ground)
    }
  }
}

export const tenants = {
  book: ['FOLIO & FERN', 0x255f5b], coffee: ['COPPERPOT', 0xb4612f],
  scoop: ['SCOOP STREET', 0xf6a5c0], donut: ['GLAZEWORKS', 0xcdb4e6], tap: ['HOPVINE', 0x242520],
};
const mixes = {
  plaza: ['donut', 'book', 'coffee', 'tap', 'scoop'], market: ['scoop', 'coffee', 'book', 'donut'],
  main: ['book', 'tap', 'coffee'], corner: ['coffee', 'book', 'donut'], village: ['tap', 'scoop', 'book'],
};

export function districtFronts(models, { offset, colliders }) {
  for (const [a, b, r, h] of stops) {
    const x = a - offset.x, z = b - offset.z, g = models.ground(a, b);
    colliders.add(x - r, g - 0.3, x + r, g + h, z - r, z + r, 1);
  }
  for (const { kind, at, yaw, width, front, shops } of rows) {
    function put(key, u, d, build, y = 0.056, span = 0) {
      const [x, z] = at(u, d);
      models.put(key, x, y, z, yaw, build, [195, 72, 32], span);
    }
    function solid(u, d, radius, h) {
      const [a, b] = at(u, d), x = a - offset.x, z = b - offset.z;
      const g = models.ground(a, b);
      colliders.add(x - radius, g - 0.3, x + radius, g + h, z - radius, z + radius, 1);
    }
    if (shops) {
      const mix = mixes[kind], step = width / mix.length;
      mix.forEach((type, i) => {
        const [id, paint] = tenants[type];
        put('metro-' + type + '-' + width, (i + 0.5) * step - width / 2, 0.37,
          b => { b.plinth(step - 0.12); shop(b, step - 0.12, id, type, paint); }, 0.056, step);
      });
      for (let i = 0; i < width; i++) solid(i + 0.5 - width / 2, 0.68, 0.67, 3.75);
      if (width === 45) {
        for (const sign of [-1, 1]) {
          const u = sign * (width / 2 - 2);
          put('metro-box', u, 3.36, b => flowerBox(b));
          solid(u, 3.36, 0.94, 1.1);
        }
        put('metro-bench', -width / 6, 2.32, bench);
        solid(-width / 6, 2.32, 0.96, 1.1);
      }
      continue;
    }
    if (kind === 'civic') {
      put('fountain', 0, 12, fountain);
      solid(0, 12, 1.83, 2.5);
      for (const sign of [-1, 1]) {
        put('metro-bench', sign * 6.7, 9, bench);
        put('metro-box', sign * 9, 9, b => flowerBox(b));
        solid(sign * 6.7, 9, 0.92, 1.1);
        solid(sign * 9, 9, 0.88, 1.1);
      }
    }
    for (const sign of [-1, 1]) {
      const gap = kind === 'college' ? 3.6 : 8;
      for (let i = 0; i < 6 && gap + i * 2.6 + 1.3 < width / 2; i++) {
        const u = sign * (gap + i * 2.6);
        put('metro-rail', u, front - 0.5, rail);
        for (const dx of [-0.88, 0, 0.88]) solid(u + dx, front - 0.5, 0.44, 1.2);
      }
      put('metro-pier', sign * (gap - 1.31), front - 0.5, lampPier);
      solid(sign * (gap - 1.31), front - 0.5, 0.43, 2.8);
    }
  }
}
