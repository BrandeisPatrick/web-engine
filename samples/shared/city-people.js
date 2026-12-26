// The city demos' pedestrians: the Blender people kit (samples/public/people/, world/People.js) walking the streets round
// the player (world/StreetPeople.js), for a city with a `people` setting: { place (People.js PLACES: its clothes), streets
// (PEOPLE_DENSITY: how busy it is), placeAt?(world) -> (x, z) => another place's clothes there }. The desktop tier loads the
// whole kit; phones a small file without the near level, and
// few people. ?nopeople leaves them out, ?people=<n> sets how many at most.
import { loadPeople, StreetPeople } from '@vibe/engine/world';

const DESKTOP = { max: 110, radius: 105, crowd: {} };
const PHONE = { max: 14, radius: 60, density: 0.5, crowd: { lod: [0, 16, 34, 90], shadowFar: 18, shadowLevel: 2 } };

/** The kit for this city and tier, fetched beside the map (null: none). */
export function peopleKit(game) {
  if (!game.city.people || game.flag('nopeople') || game.params.get('people') === '0') return null;
  return loadPeople(`${import.meta.env.BASE_URL}people/`, { lite: !game.desk }).catch((e) => { console.warn('[city] no people', e); return null; });
}

/** Put the people in the finished world: a world plugin (updated with it); game.people. */
export function cityPeople(game, kit) {
  const { world, scene, camera, city, params } = game, T = game.desk ? DESKTOP : PHONE;
  const info = { x: 0, z: 0, fx: 0, fz: -1, hl: 2.4, hw: 0.95, speed: 0 };
  const car = () => { // the player's car, for the rule that people step clear of it
    const p = game.player, c = p && p.vc;
    if (!c || !p.root.visible) return null;
    info.x = c.position.x; info.z = c.position.z; info.fx = -Math.sin(c.heading); info.fz = -Math.cos(c.heading);
    info.hl = p.spec.length / 2; info.hw = p.spec.width / 2; info.speed = c.speed;
    return info;
  };
  const { placeAt, ...dress } = city.people;
  const people = game.people = new StreetPeople({ world, kit, ...dress, placeAt: placeAt && placeAt(world), camera, car, seed: 4711, ...T, max: Math.round(T.max * (game.S.world.crowd || 1)), ...(params.has('people') && { max: Math.max(1, +params.get('people') || T.max) }) });
  scene.add(people.mesh);
  world.plugins.push(people); world.people = people;
  people.scatter(game.start.x, game.start.z, 4711);
  return people;
}
