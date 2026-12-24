// Atlanta's street life (samples/shared/street-life.js, world/StreetLifePlan.js): a city that builds: plots and cranes, markets in the
// parks, a parade, hydrants open in the heat.
// ?nolife leaves it out, ?life=<seed>: other places.
export const LIFE = {
  mix: { works: 4, delivery: 2, patch: 2.5, van: 1.5, breakdown: 1.5, foodtrucks: 2.5, film: 2.5, hydrant: 0.7, scaffold: 2, race: 1.5, parade: 1.5, market: 2.5, stage: 2, pigeons: 0.8, flags: 0.7 },
  spacing: 150, plots: 360, shut: 1100, air: { heli: true, blimp: [0, 0] }, siren: [70, 150], refuse: [40, 100],
  open: ['Peachtree Street Northeast', 'Peachtree Street Northwest', 'Peachtree Street Southwest', 'Ponce de Leon Avenue Northeast'], // never shut
};
