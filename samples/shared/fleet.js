// The cars modelled in Blender that every city shares (tools/blender/cars/, samples/public/vehicles/<type>/): one entry
// per car, so a new car is one entry here. Each: `type` (the vehicle type loadVehicleModel registers), `share` (its
// share of the traffic, in a city's `mix` beside the city's own: cabs, buses), `car` (if the player can drive it, its
// def: city-car.js EngineCar, with its sound and gearbox; tune: physics over the body's spec, nyc-night/cars.js carSpec).
// A city takes FLEET_TYPES for the kit's `models`, fleetMix() into its traffic `mix` and FLEET_CARS among its `cars`;
// on phones it loads only the cars the player drives (the traffic-only models cost downloads; a mix skips a type that
// is not loaded).

// ?vans=n: n times the vans' share of the traffic (the livery pictures)
const VANS = +(globalThis.location && new URLSearchParams(location.search).get('vans')) || 1;

// every car: the Miami car's fix for a steer key held through a fast bend (the tail swung round at 60 km/h and up): the
// rear holds a little more than the front, so at the limit the nose runs wide first, and full key at speed asks for
// about what the grip can give (a lower lock floor, less lock added for a slide)
export const HOLDS = { rearGrip: 1.1, steerBase: 0.02, steerGain: 1.05, steerSlipGain: 0.3 };

export const FLEET = [
  {
    type: 'saloon', share: 0.16,
    car: {
      id: 'saloon', type: 'saloon', color: 0x1f3f7c, name: 'Saloon', blurb: 'Quick and composed. A six on a six-speed.',
      // a turbocharged straight-six on a six-speed automatic (100 km/h in sixth at ~2400 rpm); about 6 s to 100 km/h, 210 km/h
      engine: { cylinders: 6, gain: 1.05, seed: 6 },
      gearbox: { ratios: [380, 228, 162, 126, 104, 86], idle: 700, redline: 6800, upshift: 6000, cruise: 2000, launch: 2700 },
      tune: { motorPower: 165e3, motorPeakForce: 7200, vMax: 61, mu: 1.04, brakeDecel: 10.5, antiRoll: 0.6, ...HOLDS },
    },
  },
  // vans in the liveries that fit them (world/Liveries.js), traffic only
  { type: 'van-cargo-high', share: 0.04 * VANS },
  { type: 'van-cargo-low', share: 0.04 * VANS },
  { type: 'van-shuttle', share: 0.025 * VANS },
];

export const FLEET_TYPES = FLEET.map((f) => f.type);
export const FLEET_CARS = FLEET.filter((f) => f.car).map((f) => f.car);
/** The fleet's traffic shares, { type: share }, to spread into a city's `mix`. */
export const fleetMix = () => Object.fromEntries(FLEET.map((f) => [f.type, f.share]));
