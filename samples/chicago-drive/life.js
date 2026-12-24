// Chicago's street life (samples/shared/street-life.js, world/StreetLifePlan.js): the Loop in the morning: cranes, lane closures, a race,
// food trucks.
// ?nolife leaves it out, ?life=<seed>: other places.
export const LIFE = {
  mix: { works: 4, delivery: 3, patch: 2.5, van: 1.5, breakdown: 1, foodtrucks: 2.5, film: 1, steam: 1.5, scaffold: 3, race: 2, parade: 1, market: 2, stage: 1.5, pigeons: 1, flags: 1 },
  spacing: 135, plots: 380, shut: 1000, air: { heli: true, blimp: [900, -200], fireworks: true }, siren: [60, 130], refuse: [30, 80],
  open: ['West Lake Street', 'East Lake Street', 'North Michigan Avenue', 'South Michigan Avenue', 'North State Street'], // never shut
};
