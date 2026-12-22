// Details tied to surveyed frontages in Atlanta. Install as a MapWorld plugin so placement sees
// the sampled trees and furniture before the loader releases their arrays. All authoring coordinates are in
// the map's bake frame. The artist can inspect the base scenery independently with &nodetails.
import { streetArt } from '../../shared/street/art.js';
import { StreetModels } from '../../shared/street/model.js';
import { rondelle } from '../../shared/street/hotel.js';
import { curb } from './curb.js';
import { whitlock } from '../../shared/street/tower.js';
import { storefronts, storeDressing, shopSpace } from './shops.js';
import { park, parkEntry } from './park.js';
import { connector } from './connector.js';
import { dressedDeck, garages, garageSpace } from './garage.js';

const hotel = { x: 256.75, z: 129.5, yaw: Math.atan2(43.4, 0.1) };
const tower = { x: 284.45, z: 177.35, yaw: Math.atan2(-25.9, -0.3) };

export function streetDetails({ desk, flag, lights }) {
  let models;
  const entrances = !flag('nolandmarks') && (desk || !flag('noclod'));
  return {
    name: 'streetDetails',
    lights: [],
    active: 0,
    storeDressing, dressedDeck,
    reserve: (x, z, r) => shopSpace(x, z, r) || parkEntry(x, z, r) || garageSpace(x, z, r) || entrances && ((x + r > 256 && x - r < 262.1 && z + r > 118 && z - r < 141)
      || (x + r > 278 && x - r < 285 && z + r > 151 && z - r < 201)),
    afterProps(ctx) {
      const { offset, colliders, world, groundAt } = ctx;
      models = new StreetModels(streetArt(desk), desk, offset, groundAt);
      if (entrances) {
        const g = models.put('rondelle', hotel.x, 0, hotel.z, hotel.yaw, rondelle, [240, 100, 46], 20);
        const f = models.put('whitlock', tower.x, 0, tower.z, tower.yaw, whitlock, [220, 94, 41], 40);
        // The entrance projects past the building collider. Its two permanent piers sit behind the kerb.
        for (const s of [-1, 1]) {
          const x = hotel.x + 4.45 + s * 10 * Math.cos(hotel.yaw) - offset.x, z = hotel.z - s * 10 - offset.z;
          colliders.add(x - 0.42, g - 0.5, x + 0.42, g + 5.3, z - 0.42, z + 0.42, 1);
        }
        // Nearby fixtures use the city's clustered lights on desktop. On a phone one downward lamp
        // shares the existing pool, so no new light slots or shader variants are needed.
        if (world.clustered) {
          for (const z of [121.5, 129.5, 137.5]) {
            this.lights.push({ x: 259.7 - offset.x, y: g + 5.03, z: z - offset.z, range: 9, power: 47 });
          }
          for (const z of [175.2, 179.5]) this.lights.push({ x: 286.8 - offset.x, y: f + 3.41, z: z - offset.z, range: 6, power: 18 });
        } else world.props.lampHeads.push([259.9 - offset.x, g + 5.1, 129.5 - offset.z, 47 / 260]);
      }
      const shops = storefronts(models, ctx, this.lights);
      const furniture = curb(models, ctx);
      park(models, ctx, this.lights);
      const parking = garages(models, ctx, this.lights);
      const highway = connector(models, ctx, this.lights);
      this.districtFronts?.(models, ctx);
      const group = models.build();
      this.stats = { ...models.stats, ...furniture, ...highway, ...parking, shops };
      return group;
    },
    update(dt, p, darkness) {
      models.update(p, darkness, dt);
      if (!lights || !p) return;
      // Bounce onto the walk, never back up into the sign. Fade both with distance and through dusk.
      // Distant fixtures can share slots. Clear the tail even after a jump between starts.
      let slot = 0;
      for (let i = 0; i < this.lights.length && slot < lights.max; i++) {
        const { x, y, z, range, power, cool } = this.lights[i];
        const gain = Math.min(1, (darkness - 0.17) * 1.75, (76 - Math.hypot(p.x - x, p.z - z)) / 20);
        if (gain <= 0) continue;
        const v = gain * power;
        lights.spot(slot++, x, y, z, range, v, v * (cool ? 0.9 : 0.64), v * (cool ? 0.76 : 0.35), 0, -1, 0, 0.84, 0.32);
      }
      for (let i = slot; i < this.active; i++) lights.off(i);
      this.active = slot;
    },
  };
}
