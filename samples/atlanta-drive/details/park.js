// The Peachtree face of Woodruff Park. Local x follows the curb southwest along the map edge,
// local z points to the carriageway. 9.5 m from the centre line the paving gives way to lawn.
import { bench } from '../../shared/street/fixtures.js';
import { lampPier, nameplate, notice, plaza, rail } from '../../shared/street/park.js';
import { fountain } from '../../shared/street/fountain.js';

const yaw = -Math.PI / 2 - Math.atan2(13.5, 29.8);
const c = Math.cos(yaw), s = Math.sin(yaw);
const point = (u, d) => [197.4 + c * u - s * d, 454.7 - s * u - c * d];

export function parkEntry(x, z, r) {
  if (x < 195 || x > 208 || z < 459 || z > 472) return false;
  const u = c * (x - 197.4) - s * (z - 454.7), d = -s * (x - 197.4) - c * (z - 454.7);
  return u > 6.45 - r && u < 12.57 + r && d > 5.8 - r && d < 15 + r;
}

/** The level ground under the fountain and its paving (map.pads). */
export const parkPad = () => ({ p: [[-6.5, 5], [27.5, 5], [27.5, 23], [-6.5, 23]].map(([u, d]) => point(u, d)), blend: 9 });

export function park(models, { offset, colliders, world }, lights) {
  const ground = (x, z) => models.ground(x, z);
  const place = (id, u, d, build, y = 0, a = 0) => {
    const [x, z] = point(u, d);
    models.put(id, x, y, z, yaw + a, build, [188, 89, 34]);
  };
  // Cover a diagonal wall with short boxes rather than filling its shadow across the walk.
  const solid = (u, d, width, depth, h) => {
    const n = Math.max(1, Math.ceil(width / 0.77));
    for (let j = 0; j < n; j++) {
      const [x, z] = point(u + width * ((j + 0.5) / n - 0.5), d);
      const a = (Math.abs(c) * width / n + Math.abs(s) * depth) * 0.5;
      const b = (Math.abs(s) * width / n + Math.abs(c) * depth) * 0.5;
      const g = ground(x, z);
      colliders.add(x - offset.x - a, g - 0.2, x - offset.x + a, g + h, z - offset.z - b, z - offset.z + b, 3);
    }
  };
  const center = 9.45, basin = 14.13;
  place('paving', center, basin, plaza);
  place('fountain', center, basin, fountain, 0.06);
  const [fx, fz] = point(center, basin);
  for (const [r, w, h] of [[1.38, 1.38, 0.61], [1.902, 0.655, 0.61], [0.655, 1.902, 0.61], [0.462, 0.462, 2.55]]) {
    colliders.add(fx - offset.x - r, ground(fx, fz) - 0.2, fx - offset.x + r, ground(fx, fz) + h, fz - offset.z - w, fz - offset.z + w, 3);
  }
  for (const u of [-4.62, -2.02, 16.35, 18.95, 21.55, 24.15]) {
    place('rail', u, 10.81, rail);
    solid(u, 10.81, 2.6, 0.37, 1.221);
  }
  for (const u of [-0.28, 5.89, 13.13, 25.78]) {
    place('gate-lamp', u, 10.805, lampPier);
    solid(u, 10.805, 0.862, 0.847, 2.104);
    const [x, z] = point(u, 10.336);
    if (world.clustered) lights.push({ x: x - offset.x, z: z - offset.z, y: ground(x, z) + 2.575, range: 6, power: 17 });
    else if (u === 5.89 || u === 13.13) world.props.lampHeads.push([x - offset.x, ground(x, z) + 2.52, z - offset.z, 13 / 260]);
  }
  place('park-name', 2.817, 10.821, nameplate);
  solid(2.817, 10.64, 5.32, 1.053, 1.947);
  place('notice', 14.76, 11.441, notice, 0, -0.401);
  solid(14.76, 11.441, 2.218, 0.758, 2.511);
  for (const u of [17.05, 21.05]) {
    place('bench', u, 12.233, bench, 0, Math.PI);
    solid(u, 12.233, 1.856, 0.521, 0.879);
  }
  if (world.clustered) lights.push({ x: fx - offset.x, z: fz - offset.z, y: ground(fx, fz) + 2.58, range: 5.4, power: 16 });
}
