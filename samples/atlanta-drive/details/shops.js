// Street-level replacements for five specific walls, measured in the bake frame.
// Each line runs from a visitor's left to right. The long brick building has four tenants.
import { flowerBox } from '../../shared/street/fixtures.js';
import { patio, sandwichBoard } from '../../shared/street/cafe.js';
import { bookCart } from '../../shared/street/displays.js';
import { shop } from '../../shared/street/shops.js';
import { theatre } from '../../shared/street/lyric.js';

const fronts = [
  [339.4, 108.8, 320.9, 108.5, [['lyric', 'theatre', 0x801d29, 1]], 1.57],
  [280.6, 108.1, 280.4, 132, [['PORCHLIGHT', 'coffee', 0x1b2f52, 1]]],
  [279.6, 139, 279.6, 151.7, [['GLAZEWORKS', 'donut', 0xcdb4e6, 1]]],
  [279.3, 203, 279.1, 225.6, [['COPPERPOT', 'coffee', 0xb4612f, 1]]],
  [255.6, 231.2, 256.7, 151.2, [
    ['HOPVINE', 'tap', 0x242520, 0.292], ['canopy', 'entry', 0x1b2f52, 0.493],
    ['SCOOP STREET', 'scoop', 0xf6a5c0, 0.724], ['FOLIO & FERN', 'book', 0x255f5b, 1],
  ]],
].map(([x, z, u, v, tenants, apron = 2.88]) => {
  const w = Math.hypot(u - x, v - z);
  return { x, z, w, c: (u - x) / w, s: (z - v) / w, tenants, apron };
});

// Only retire the engine's sign and awning on the wall which carries a model.
export function storeDressing(x, z, length) {
  return !fronts.some(f => Math.abs(f.w - length) < 0.65 &&
    Math.abs(x - f.x - f.c * f.w / 2) < 0.5 && Math.abs(z - f.z + f.s * f.w / 2) < 0.5);
}

export function shopSpace(x, z, r) {
  if (x < 251 || x > 341 || z < 104 || z > 235) return false;
  for (const f of fronts) {
    const along = f.c * (x - f.x) - f.s * (z - f.z);
    if (along < -r || along > f.w + r) continue;
    const depth = f.s * (x - f.x) + f.c * (z - f.z);
    if (depth > -r && depth < f.apron + r) return true;
  }
  return false;
}

export function storefronts(models, { offset, colliders, world }, lights) {
  let count = 0;
  for (const { x, z, w, c, s, tenants } of fronts) {
    let prev = 0;
    const angle = Math.atan2(s, c);
    for (const [id, kind, color, end] of tenants) {
      const width = w * (end - prev) - 0.165, u = w * (prev + end) / 2;
      // The long frontage has 400 mm projecting brick piers. Set its display backs 74 mm past them.
      const step = tenants.length > 1 ? 0.20 : 0;
      const px = x + u * c + s * step, pz = z - u * s + c * step;
      prev = end;
      const pos = (a, d) => [px + c * a + s * d, pz - s * a + c * d];
      const obstacle = (a, d, hw, hd, h) => {
        const [mx, mz] = pos(a, d), rx = Math.abs(c) * hw + Math.abs(s) * hd, rz = Math.abs(s) * hw + Math.abs(c) * hd;
        const g = models.ground(mx, mz);
        colliders.add(mx - offset.x - rx, g - 0.3, mx - offset.x + rx, g + h, mz - offset.z - rz, mz - offset.z + rz, 1);
      };
      const displayAt = (key, a, d, yaw, build, hw, hd, h) => {
        const [x, z] = pos(a, d);
        models.put(key, x, 0.17, z, angle + yaw, build, [94, 67, 26]);
        obstacle(a, d, hw, hd, h);
      };
      const g = models.put(id, px, 0.17, pz, angle, b => { b.plinth(width); if (kind === 'theatre') theatre(b, width); else shop(b, width, id, kind, color); }, [185, 72, 26], width);
      count++;
      // The back half runs into the real wall. Only the step out from that wall is new.
      obstacle(0, 0.446 - step / 2, width / 2, 0.475 + step / 2, 3.92);
      if (kind === 'theatre') {
        obstacle(0, 1.036, 1.024, 0.459, 3.1);
        if (world.clustered) for (const a of [-2.43, 2.43]) {
          const [x, z] = pos(a, 1.749);
          lights.push({ x: x - offset.x, z: z - offset.z, y: g + 2.875, range: 6, power: 19 });
        } else {
          const [x, z] = pos(0, 1.795);
          world.props.lampHeads.push([x - offset.x, g + 2.87, z - offset.z, 19 / 260]);
        }
        continue;
      } else if (id === 'COPPERPOT') {
        for (const a of [-7.67, -4.31, 4.31, 7.67]) {
          const shaded = Math.abs(a) > 6;
          displayAt(shaded ? 'parasol' : 'bistro', a, shaded ? 2.892 : 2.062, 0, b => patio(b, shaded), 0.913, 0.461, 1.01);
        }
        displayAt('menu', 1.893, 1.87, -0.921, sandwichBoard, 0.38, 0.38, 1.41);
      } else if (kind === 'book') {
        displayAt('book-cart', 3.471, 1.616, -0.4, bookCart, 0.53, 0.34, 1.314);
      } else if (kind === 'tap' || kind === 'scoop') {
        for (const a of [-1, 1]) displayAt('patio-planter', a * width * 0.351, 1.464, 0, b => flowerBox(b, 2.53), 1.274, 0.374, 0.763);
      }
      if (world.clustered) for (const a of width > 20 ? [-width / 4, width / 4] : [0]) {
        const [x, z] = pos(a, 1.376);
        lights.push({ x: x - offset.x, z: z - offset.z, y: g + 2.841, range: 5.8, power: kind === 'entry' ? 23 : 15 });
      }
    }
  }
  return count;
}
