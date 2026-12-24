// New York's street life (samples/shared/street-life.js, world/StreetLifePlan.js): Midtown after dark: works, vans, steam, carts, a film shoot, sirens.
// ?nolife leaves it out, ?life=<seed>: other places.
export const LIFE = {
  mix: { works: 3, delivery: 4, patch: 2, van: 2, breakdown: 0.5, foodtrucks: 3, film: 2, steam: 5, scaffold: 4, race: 0, parade: 1, market: 1, stage: 1.5, pigeons: 1, flags: 1 },
  spacing: 125, plots: 380, shut: 1100, air: { heli: true }, siren: [45, 100], refuse: [40, 90],
  open: ['7th Avenue', 'Broadway', '6th Avenue'], // never shut
};
