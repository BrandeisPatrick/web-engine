// A city's street life in the city kit (city-game.js): each city's own mix of what goes on (LIFE), the plan made while
// the map is prepared, the works kit loaded beside the world, the scenes run by StreetLife (world/StreetLife.js), the
// siren and the refuse truck handed to the traffic, the car's knocks. ?nolife leaves all of it out; ?life=<seed>: another
// set of places. game.life: the StreetLife (life.people(): a place for each person of the scenes, for the people's code).
//
//   const life = cityLife(game);                       // before the world; null: none (no mix, ?nolife)
//   new MapWorld({ ..., life: life && life.plan })     // the plan, from the prepared map
//   await life.ready();                                // the world is loaded: the kit parsed, the scenes round the start
//   life.fixed(dt, player);  life.update(dt, alpha, player);     // after the car's step; after the world
import { LIFE_SOUNDS } from '@vibe/engine/audio';
import { loadWorksKit, planStreetLife, StreetLife } from '@vibe/engine/world';

const BASE = import.meta.env.BASE_URL;
/**
 * What goes on where. mix: how often a kind comes against the others (StreetLifePlan.js); spacing: metres from one to
 * the next; plots: metres between building sites; shut: between streets shut for a race or a parade; clear: where it
 * keeps away from, [x, z, radius] in the bake frame (the start); air: a news helicopter, a blimp round a point, fireworks
 * over the water after dark; units: the vehicles the traffic drives for it and how long (s) one stays away.
 */
export const LIFE = {
  'nyc-night': { // Midtown after dark: works, vans, steam, carts, a film shoot, sirens
    mix: { works: 3, delivery: 4, patch: 2, van: 2, breakdown: 0.5, foodtrucks: 3, film: 2, steam: 5, scaffold: 4, race: 0, parade: 1, market: 1, stage: 1.5, pigeons: 1, flags: 1 },
    spacing: 125, plots: 380, shut: 1100, air: { heli: true }, siren: [45, 100], refuse: [40, 90],
  },
  'chicago-drive': { // the Loop in the morning: cranes, lane closures, a race by the lake, food trucks
    mix: { works: 4, delivery: 3, patch: 2.5, van: 1.5, breakdown: 1, foodtrucks: 2.5, film: 1, steam: 1.5, scaffold: 3, race: 2, parade: 1, market: 2, stage: 1.5, pigeons: 1, flags: 1 },
    spacing: 135, plots: 380, shut: 1000, air: { heli: true, blimp: [900, -200], fireworks: true }, siren: [60, 130], refuse: [30, 80],
  },
  'atlanta-drive': { // a city that builds: plots and cranes, markets in the parks, a parade, hydrants open in the heat
    mix: { works: 4, delivery: 2, patch: 2.5, van: 1.5, breakdown: 1.5, foodtrucks: 2.5, film: 2.5, hydrant: 0.7, scaffold: 2, race: 1.5, parade: 1.5, market: 2.5, stage: 2, pigeons: 0.8, flags: 0.7 },
    spacing: 150, plots: 360, shut: 1100, air: { heli: true, blimp: [0, 0] }, siren: [70, 150], refuse: [40, 100],
  },
  'miami-drive': { // the beach: food trucks, stages, a race on the sand streets, a blimp, fireworks off the shore
    mix: { works: 2.5, delivery: 2, patch: 2, van: 1.5, breakdown: 1.5, foodtrucks: 4, film: 2, hydrant: 0.8, scaffold: 1.5, race: 2, parade: 1.5, market: 2.5, stage: 3, pigeons: 0.8, flags: 1 },
    spacing: 160, plots: 520, shut: 1300, air: { heli: true, blimp: [200, 100], fireworks: true }, siren: [70, 150], refuse: [40, 100],
  },
};
const UNITS = { // sizes as the kit's pieces (tools/blender/works/events.py)
  fireEngine: { L: 9.2, W: 2.5, H: 3.3, Hc: 3.2, WB: 5.2, wheelR: 0.52, track: 2, ohF: 1.65 }, ambulance: { L: 6.9, W: 2.3, H: 2.95, Hc: 2.8, WB: 4.1, wheelR: 0.4, track: 1.9, ohF: 1.1 },
  refuseTruck: { L: 8.8, W: 2.5, H: 3.3, Hc: 3.25, WB: 4.85, wheelR: 0.5, track: 2, ohF: 1.5 },
};

/** @param {any} game  the city kit's game (before its world) */
export function cityLife(game) {
  const C = LIFE[game.city.name], phone = !game.desk;
  if (!C || game.flag('nolife')) return null;
  const roles = [];
  if (!phone) {
    if (C.siren) for (const [i, piece] of ['fireEngine', 'ambulance'].entries()) roles.push({ type: `life-${piece}`, piece, role: 'siren', ...UNITS[piece], every: C.siren.map((v) => v * 1.6), first: i ? C.siren[1] : C.siren[0] * 0.5 });
    if (C.refuse) roles.push({ type: 'life-refuseTruck', piece: 'refuseTruck', role: 'refuse', ...UNITS.refuseTruck, every: C.refuse, first: 4 });
  }
  const kitP = loadWorksKit(`${BASE}works/`, { lite: phone }).catch((e) => { console.warn('[life] no works kit', e); return null; });
  let plan = null, life = null;
  return {
    /** MapWorld's `life` option. */
    plan(data, world) {
      const o = world.offset, near = (p, r) => [p[0], p[1], r];
      plan = planStreetLife(data, {
        ...C, seed: +(game.params.get('life') || 0) || 5, charted: world.charted,
        clear: [[0, 0, 45], ...(data.starts || []).filter((s) => s && s.p).map((s) => near(s.p, 40)), ...(C.clear || []).map((c) => [c[0] - o.x, c[1] - o.z, c[2]])],
      });
      const sirens = game.S.world.traffic && !game.flag('notraffic') ? roles : [];
      plan.traffic.roles = sirens.map(({ piece, ...r }) => r);
      return plan;
    },
    async ready() {
      const { world, physics, renderer, scene, start } = game, kit = await kitP, near = (p, r) => [p[0] - world.offset.x, p[1] - world.offset.z, r];
      if (!kit || !plan) return;
      if (game.sfx) for (const [name, spec] of Object.entries(LIFE_SOUNDS)) game.sfx.define(name, spec);
      life = game.life = new StreetLife({
        world, physics, plan, kit, renderer, sfx: phone ? null : game.sfx, phone, city: game.city.name, reach: phone ? 150 : 300, castShadow: !phone,
        air: phone ? {} : { ...C.air, blimp: C.air.blimp && near(C.air.blimp) }, roles: world.traffic ? plan.traffic.roles.map((r, i) => ({ ...r, piece: roles[i].piece })) : [],
      });
      life.drop(start.x, start.z, 28); // nothing in the car's way at the start
      scene.add(life.group);
      life.update(0, game.camera.position.clone().set(start.x, physics.getGroundHeight(start.x, start.z) + 2, start.z), world.atmo.darkness);
    },
    /** Its loose things against the car, after the car's step. */
    fixed(dt, player) { if (!life) return; const hit = life.couple(player.vc); life.step(dt); if (player.knock) player.knock(hit, life); },
    /** Engine.warmUp states: what the scenes draw only now and then. */
    warm: () => (life && life.fx ? [() => life.warm()] : []),
    update(dt, alpha, player) { if (life) life.update(dt, game.camera.position, game.world.atmo.darkness, alpha, player && player.vc); },
    /** The road works the city lays itself (LooseProps spots): the scenes keep off them. */
    keepOff(spots) { if (life) for (const s of spots) life.drop(s.x, s.z, 6); },
  };
}
