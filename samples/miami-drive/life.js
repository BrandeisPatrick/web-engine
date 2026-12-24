// Miami's street life (samples/shared/street-life.js, world/StreetLifePlan.js): food trucks, stages, a race, an airship, fireworks off the
// shore.
// ?nolife leaves it out, ?life=<seed>: other places.
export const LIFE = {
  mix: { works: 2.5, delivery: 2, patch: 2, van: 1.5, breakdown: 1.5, foodtrucks: 4, film: 2, hydrant: 0.8, scaffold: 1.5, race: 2, parade: 1.5, market: 2.5, stage: 3, pigeons: 0.8, flags: 1 },
  spacing: 160, plots: 520, shut: 1300, air: { heli: true, blimp: [200, 100], fireworks: true }, siren: [70, 150], refuse: [40, 100],
  open: ['Collins Avenue', 'Ocean Drive', 'Washington Avenue', 'Biscayne Boulevard', 'Alton Road'], // never shut
};
