// The cars modelled in Blender that the cities share (tools/blender/cars/, samples/public/vehicles/<type>/): one entry
// per car, so a new car is one entry here. Each: `type` (the vehicle type loadVehicleModel registers), `share` (its
// share of the traffic, in a city's `mix` beside the city's own: cabs, buses), `car` (if the player can drive it, its
// def: city-car.js EngineCar, with its sound and gearbox; tune: physics over the body's spec, carSpec below).
// Each city carries its own set (CITY_FLEETS): cityFleet(name or [types]) -> { types, cars, mix(own) }: `types` for the
// kit's `models` (the city downloads only these), mix(own) its traffic `mix`, `cars` among its `cars` (drivable(c)
// adds the spec the kit builds the controller from). On phones a city loads only the cars the player drives (the
// traffic-only models cost downloads; a mix skips a type that is not loaded).
// The whole-fleet exports (FLEET_TYPES, FLEET_CARS, fleetMix) are every car, for a city without a set of its own.
import { carSpecFor, TRAFFIC_TYPES } from '@vibe/engine/world';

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
      tune: { motorPower: 165e3, motorPeakForce: 7200, vMax: 61, mu: 1.04, brakeDecel: 12.5, antiRoll: 0.6, ...HOLDS },
    },
  },
  {
    type: 'coupe', share: 0.05,
    car: {
      id: 'v8-coupe', type: 'coupe', color: 0x8a1a14, name: 'Coupe', blurb: 'A V8 fastback. Loud, quick, light at the back.',
      // a big naturally aspirated V8 on a six-speed (100 km/h in sixth at ~2200 rpm); about 5 s to 100 km/h, 250 km/h
      engine: { cylinders: 8, gain: 1.2, seed: 9 },
      gearbox: { ratios: [290, 185, 140, 115, 100, 80], idle: 750, redline: 7000, upshift: 6500, cruise: 1900, launch: 3200 },
      // rear-wheel drive with a lot of torque: wide rear tyres, a firm car, the rear holds less than the saloon's
      tune: { motorPower: 285e3, motorPeakForce: 9400, vMax: 71, limiterRamp: 5, CdA: 0.64, mu: 1.1, Bf: 11, Br: 12,
        suspensionTravel: 0.13, suspensionSag: 0.36, suspensionDamping: 0.62, antiRoll: 0.65, brakeDecel: 13.5, ...HOLDS },
    },
  },
  {
    type: 'crossover', share: 0.12,
    car: {
      id: 'crossover', type: 'crossover', color: 0x2d4a3e, name: 'Crossover', blurb: 'A turbo four, all-wheel drive. Tall, calm, sure-footed.',
      // a turbocharged four on a six-speed automatic (100 km/h in sixth at ~2200 rpm); about 7.5 s to 100, 200 km/h
      engine: { cylinders: 4, gain: 0.95, seed: 4 },
      gearbox: { ratios: [360, 225, 160, 128, 108, 80], idle: 750, redline: 6300, upshift: 5600, cruise: 1700, launch: 2500 },
      // all-wheel drive, soft springs, more roll than a car: the tall body leans
      tune: { motorPower: 150e3, motorPeakForce: 7600, frontDrive: 0.4, vMax: 58, CdA: 0.85, mu: 0.98,
        suspensionTravel: 0.18, suspensionSag: 0.42, suspensionDamping: 0.5, antiRoll: 0.55, brakeDecel: 12, ...HOLDS },
    },
  },
  {
    type: 'pickup-crew', share: 0.05,
    car: {
      id: 'pickup-crew', type: 'pickup-crew', color: 0x1f2a36, name: 'Pickup', blurb: 'A V8 truck. Heavy and tall: brake early, it leans and floats.',
      // a big V8 on a six-speed automatic that lugs (100 km/h in sixth at ~1950 rpm); about 7 s to 100 km/h, 185 km/h
      engine: { cylinders: 8, gain: 1.1, seed: 11 },
      gearbox: { ratios: [250, 170, 135, 118, 106, 70], idle: 650, redline: 5800, upshift: 5200, cruise: 1600, kickdown: 2600, launch: 2400 },
      // 2.6 t on all-terrain tyres: long soft springs, little anti-roll, the least grip (it stops in ~40 m), a slow steer
      tune: { motorPower: 250e3, motorPeakForce: 12000, vMax: 52, limiterRamp: 3, CdA: 1.15, mu: 0.92, Bf: 8.5, Br: 9.5,
        suspensionTravel: 0.22, suspensionSag: 0.48, suspensionDamping: 0.45, antiRoll: 0.35, brakeDecel: 11, maxSteer: 0.6, ...HOLDS },
    },
  },
  // vans in the liveries that fit them (world/Liveries.js), traffic only
  { type: 'van-cargo-high', share: 0.04 * VANS },
  { type: 'van-cargo-low', share: 0.04 * VANS },
  { type: 'van-shuttle', share: 0.025 * VANS },
  { type: 'step-van', share: 0.03 * VANS },
];

/**
 * Each city's traffic per tier, read by the kit (city-game.js) and the checks (tools/checks/traffic-count.mjs,
 * traffic-flow.mjs): `density` cars per lane-km of freeway and of street within the recycle radius of the camera
 * (TrafficSim), `area` that radius and the one new cars are placed within, `far` the cars past the fleet along the
 * freeways (FarTraffic). Atlanta's were set by the cars in view at its start and on the Connector (25 to 35 on the
 * desktop, 15 to 20 on a phone); the other cities' keep about the fleet each had at its start before.
 */
export const CITY_TRAFFIC = {
  'atlanta-drive': {
    desktop: { density: { freeway: 4, street: 2.5 }, area: { recycleRadius: 340, spawnRadius: 270, minCars: 16, anticipate: true, populateOnJump: true }, far: { spacing: 280, max: 180 } },
    mobile: { density: { freeway: 2, street: 1.2 }, area: { recycleRadius: 260, spawnRadius: 200, minCars: 9, anticipate: true, populateOnJump: true }, far: { spacing: 300, max: 100 } },
  },
};

/** Each city's Blender cars (its code-built cabs, police and buses are its own `mix`). */
export const CITY_FLEETS = {
  'nyc-night': ['saloon', 'crossover', 'van-cargo-high', 'van-cargo-low', 'step-van'],
  'miami-drive': ['coupe', 'crossover', 'saloon', 'pickup-crew', 'van-shuttle'],
  'atlanta-drive': ['pickup-crew', 'crossover', 'saloon', 'coupe', 'van-cargo-high'],
  'chicago-drive': ['saloon', 'crossover', 'van-cargo-low', 'pickup-crew', 'step-van'],
};

/**
 * A city's set: `name` (a key of CITY_FLEETS) or a list of types. mix(own): the traffic's shares, the set's cars and
 * `own`, the city's code-built types (cabs, buses, police), every other type at 0 once one of the set is loaded (a type
 * a mix does not name keeps its default share: 70 % of Atlanta's traffic was the code-built cars it never named).
 * @param {string | string[]} name
 * @returns {{ types: string[], cars: object[], mix: (own?: Record<string, number>) => Record<string, number> }}
 */
export function cityFleet(name) {
  const types = Array.isArray(name) ? name : CITY_FLEETS[name];
  if (!types) throw new Error(`cityFleet: no set '${name}' (${Object.keys(CITY_FLEETS).join(', ')})`);
  const set = types.map((t) => FLEET.find((f) => f.type === t) || (() => { throw new Error(`cityFleet: no Blender car '${t}'`); })());
  const mix = (own = {}) => ({
    ...(TRAFFIC_TYPES.some((t) => types.includes(t.name)) && Object.fromEntries(TRAFFIC_TYPES.map((t) => [t.name, 0]))),
    ...own, ...Object.fromEntries(set.map((f) => [f.type, f.share])),
  });
  return { types, cars: set.filter((f) => f.car).map((f) => f.car), mix };
}

const ALL = cityFleet(FLEET.map((f) => f.type));
export const FLEET_TYPES = ALL.types;
export const FLEET_CARS = ALL.cars;
/** The whole fleet's traffic shares, { type: share } (mix(own) as a city's). */
export const fleetMix = ALL.mix;

/** The VehicleController spec of a car def: its body's spec with the def's tune over it (massAdd: kg on the body). */
export function carSpec(car) {
  const base = carSpecFor(car.type), { massAdd = 0, ...tune } = car.tune;
  const mass = base.mass + massAdd;
  return { ...base, ...tune, mass, yawInertia: Math.round(base.yawInertia * mass / base.mass) };
}
/** A car def the kit can drive: the spec is read when the car is made (a Blender car's needs its model loaded). */
export const drivable = (c) => ({ ...c, get spec() { return carSpec(c); } });
