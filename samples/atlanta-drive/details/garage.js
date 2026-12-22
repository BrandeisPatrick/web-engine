// The low deck on International Boulevard and the two long decks on Peachtree Center Avenue.
// Their floor slabs, outer walls and far levels still belong to the streamed building.
import { footing } from '@vibe/engine/world';
import { structure, paints, parked } from '../../shared/street/garage.js';

const fronts = [
  [416.8, 252.6, 416.5, 306.5, 26.6, 9, true],
  [416.5, 306.5, 415.9, 375.2, 20.2, 7, false],
  [400.6, 109.8, 339.4, 108.8, 14.9, 5, false],
].map(([ax, az, bx, bz, h, floors, gate]) => ({
  x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(az - bz, bx - ax),
  w: Math.hypot(ax - bx, az - bz), h, floors, gate,
}));

export const dressedDeck = (x, z, w) => fronts.some(f =>
  Math.hypot(x - f.x, z - f.z) < 0.75 && Math.abs(w - f.w) < 0.75);

export const garageSpace = (x, z, r) => x > 416.12 - r && x < 417.11 + r && z > 252 && z < 306.6 ||
  x > 415.02 - r && x < 417 + r && z > 275 - r && z < 283 + r;

/** The height of the streamed building behind a front, whose floors the front's slabs line up with. */
function floorOf(f, { world, offset, groundAt }) {
  const x = f.x - offset.x, z = f.z - offset.z;
  let ring = null, best = 1.5;
  for (const { p } of world.data.buildings) for (let i = 0; p && i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z);
    if (d < best && Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - f.w) < 1.5) { best = d; ring = p; }
  }
  return ring ? footing(ring, (u, v) => groundAt(u, v)) : groundAt(x, z);
}

export function garages(models, ctx, lights) {
  const { offset, colliders, world } = ctx;
  let parkedCars = 0;
  for (const [index, f] of fronts.entries()) {
    const { x, z, h, w, yaw, floors, gate } = f, s = Math.sin(yaw), c = Math.cos(yaw), g = floorOf(f, ctx);
    models.place('garage' + index, x, g, z, yaw, b => structure(b, f), [189, 76, 32]);
    if (gate) {
      colliders.add(x - 1.269 - offset.x, g, x + 0.12 - offset.x, g + 2.82, z - 4.124 - offset.z, z + 4.124 - offset.z, 1);
      if (world.clustered) lights.push({ x: x - 1.6 - offset.x, y: g + 2.815, z: z - offset.z, range: 6.2, power: 19 });
      else world.props.lampHeads.push([x - 1.603 - offset.x, g + 2.817, z - offset.z, 19 / 260]);
    }
    const bays = Math.round(w / 7.65) * 3;
    for (let k = 0; k < 3; k++) for (let j = 2; j < bays - 2; j++) {
      const a = (j + 0.5) * w / bays - w / 2, n = j * 61 + k * 79 + index * 37;
      if ((n * 41) % 17 < 6 || (gate && !k && Math.abs(a) < 4.98)) continue;
      const paint = n % paints.length, d = 3.132 + (n % 4) * 0.09;
      models.place('parked' + paint, x + c * a - s * d, g + 0.024 + k * h / floors, z - s * a - c * d,
        yaw + (n % 3 ? 0 : Math.PI), b => parked(b, paint), [79, 48, 26]);
      parkedCars++;
    }
  }
  return { decks: fronts.length, parkedCars };
}
