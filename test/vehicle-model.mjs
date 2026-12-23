// Headless checks for the Blender cars (src/world/VehicleModel.js) on their real files, every folder under
// samples/public/vehicles/: the three levels parse and register as a vehicle type, the spec is the files' measured
// extras, each level is under its triangle budget (the far level one geometry), the car is in the engine's frame (faces
// -Z, origin mid-length, tyres on y = 0), the four wheels are found at the spec's axles and track with the tyre's radius,
// lamps and paint are where they belong, the type joins the traffic at share 0 until a mix names it, and the files stay
// under 1.5 MB per car; a car with a level of its own for the driven car (player.glb): its budget, its measurements,
// its wheels in the hero's place and size, its surfaces from the atlas by the materials' extras (on the pickup the hero
// level has them too). createCarVisual on these types (hubs under the controller's wheels, a 10 s drive) is checked by
// test/car-visual.mjs, which registers them the same way. Run: node test/vehicle-model.mjs
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { registerVehicleModel } from '../src/world/VehicleModel.js';
import { makeVehicleGeometry, makeVehicleParts, VEHICLE_SPECS, VEHICLE_HD_TYPES } from '../src/world/Vehicles.js';
import { TRAFFIC_TYPES, typeCounts } from '../src/world/TrafficSim.js';

const DIR = new URL('../samples/public/vehicles/', import.meta.url);
let failures = 0;
const results = [];
function check(name, value, lo, hi, unit = '') {
  const ok = Number.isFinite(value) && value >= lo && value <= hi;
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(64)} ${fmt(value)} ${unit}   [${lo} .. ${hi}]`);
  return ok;
}
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(4).padStart(12) : String(x).padStart(12));
const glb = (type, l) => { const b = readFileSync(new URL(`${type}/${l}.glb`, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const types = readdirSync(DIR).filter((f) => statSync(new URL(f, DIR)).isDirectory());
check('model cars found under samples/public/vehicles/', types.length, 1, Infinity);

for (const type of types) {
  const bytes = ['hero', 'mid', 'far'].reduce((a, l) => a + statSync(new URL(`${type}/${l}.glb`, DIR)).size, 0);
  check(`${type}: three files, bytes in total`, bytes, 1, 1.5e6, 'B');
  const own = existsSync(new URL(`${type}/player.glb`, DIR)); // a level of its own for the driven car
  const r = await registerVehicleModel(type, { hero: glb(type, 'hero'), mid: glb(type, 'mid'), far: glb(type, 'far'), player: own ? glb(type, 'player') : null });
  const S = VEHICLE_SPECS[type];
  check(`${type}: registered (VEHICLE_HD_TYPES)`, VEHICLE_HD_TYPES.includes(type) ? 1 : 0, 1, 1);
  check(`${type}: spec length = the file's measured L`, S.L, r.spec.L, r.spec.L, 'm');
  check(`${type}: hero triangles`, r.tris.hero, 15000, 60000);
  check(`${type}: mid triangles`, r.tris.mid, 1000, 16000); // 16,000 (was 10,000): round spoked wheels, pinned outlines, shut lines, seat boxes
  check(`${type}: far triangles in the file`, r.tris.far, 200, 1500);
  if (own) {
    check(`${type}: player triangles (more than the hero level)`, r.tris.player, r.tris.hero + 1, 200000);
    check(`${type}: player.glb bytes`, statSync(new URL(`${type}/player.glb`, DIR)).size, 1, 1.5e6, 'B');
    const pl = makeVehicleParts(type, { lod: 'player' }), hdP = makeVehicleParts(type, { lod: 'hd' });
    check(`${type}: the player level is its own geometry (more vertices than the hero's)`, pl.body.attributes.position.count, hdP.body.attributes.position.count + 1, Infinity);
    check(`${type}: player level four wheels`, Object.keys(pl.wheels || {}).length, 4, 4);
    for (const k of Object.keys(pl.wheels || {})) check(`${type}: player caliper ${k} is a part of its own (in the wheel it would spin; triangles)`, pl.calipers[k].index.count / 3, 1, 2000);
    for (const [k, p] of Object.entries(pl.pivots || {})) check(`${type}: player wheel ${k} at the hero's (distance)`, Math.hypot(p.x - hdP.pivots[k].x, p.y - hdP.pivots[k].y, p.z - hdP.pivots[k].z), 0, 0.002, 'm');
    const tilesOf = (parts) => { const t = parts.body.attributes.aUvT, s = new Set(); for (let i = 0; i < t.count; i++) s.add(Math.round(t.getZ(i)) % 32 - 1); return s; };
    const mine = tilesOf(pl), hero = tilesOf(hdP);
    check(`${type}: player body surfaces from the atlas by material extras (tiles of 5 prisms, 7 grain)`, [5, 7].filter((k) => mine.has(k)).length, 2, 2);
    if (type === 'pickup-crew') check(`${type}: hero body surfaces from the atlas by material extras (tiles of 7 grain, 11 liner, 13 mesh)`, [7, 11, 13].filter((k) => hero.has(k)).length, 3, 3);
  }

  // the far level: one geometry, paint, head lamps at the front and tail lamps at the back, on the ground
  const far = makeVehicleGeometry(type);
  check(`${type}: far level triangles (one geometry)`, far.userData.tris, 200, 1500);
  const P = far.attributes.position.array, Lm = far.attributes.aLamp.array, Pa = far.attributes.aPaint.array;
  let paint = 0, hz = 0, hn = 0, tz = 0, tn = 0;
  for (let i = 0; i < Lm.length; i++) { paint += Pa[i] > 0.5 ? 1 : 0; if (Lm[i] === 1) { hz += P[i * 3 + 2]; hn++; } else if (Lm[i] === 2) { tz += P[i * 3 + 2]; tn++; } }
  check(`${type}: far level painted vertices (share)`, paint / Lm.length, 0.2, 0.95);
  check(`${type}: far level head lamps at the front (mean z)`, hn ? hz / hn : NaN, -S.L / 2, -S.L / 4, 'm');
  check(`${type}: far level tail lamps at the back (mean z)`, tn ? tz / tn : NaN, S.L / 4, S.L / 2, 'm');

  // the HD level: in the engine's frame (origin mid-length), tyres on the ground
  const hd = makeVehicleGeometry(type, { lod: 'hd' });
  hd.computeBoundingBox();
  const b = hd.boundingBox;
  check(`${type}: HD lowest point (tyres on y = 0)`, b.min.y, -0.005, 0.005, 'm');
  check(`${type}: HD centred along its length ((min z + max z) / 2)`, (b.min.z + b.max.z) / 2, -0.03, 0.03, 'm');
  check(`${type}: HD two draw groups (body, glass)`, hd.groups.length, 2, 2);
  check(`${type}: mid level one draw`, makeVehicleGeometry(type, { lod: 'mid' }).groups.length, 0, 0);

  // the wheels: four, at the spec's axles and track, each as round as the tyre radius
  const parts = makeVehicleParts(type, { lod: 'hd' }), zF = -S.L / 2 + S.ohF;
  check(`${type}: four wheels`, Object.keys(parts.wheels || {}).length, 4, 4);
  for (const [k, p] of Object.entries(parts.pivots || {})) {
    const zx = k[0] === 'F' ? zF : zF + S.WB, sx = k[1] === 'L' ? -1 : 1, tr = k[0] === 'F' ? S.track : S.trackRear ?? S.track;
    check(`${type}: wheel ${k} at its axle and track (worst offset)`, Math.max(Math.abs(p.z - zx), Math.abs(p.x - sx * tr / 2), Math.abs(p.y - S.wheelR)), 0, 0.01, 'm');
    const g = parts.wheels[k]; g.computeBoundingBox();
    check(`${type}: wheel ${k} radius (half height) = wheelR`, (g.boundingBox.max.y - g.boundingBox.min.y) / 2, S.wheelR - 0.01, S.wheelR + 0.01, 'm');
  }
  check(`${type}: reverse lamps (two boxes)`, (parts.reverse || []).length, 2, 2);
  check(`${type}: reverse lamps at the back (least rear z)`, Math.min(...(parts.reverse || []).map((b) => b[4])), S.L / 4, S.L / 2 + 0.05, 'm');
  const T = parts.wheels.FL.attributes.aUvT, tiles = new Set(); // aUvT.z = tile + 1 + 32 x tiles per unit
  for (let i = 0; i < T.count; i++) tiles.add((T.getZ(i) % 32) - 1);
  check(`${type}: a front wheel carries the atlas tread, sidewall and disc (of tiles 1, 2, 3)`, [1, 2, 3].filter((t) => tiles.has(t)).length, 3, 3);

  // traffic: in TRAFFIC_TYPES at share 0, in the fleet when a mix names it
  const ti = TRAFFIC_TYPES.findIndex((t) => t.name === type);
  check(`${type}: in TRAFFIC_TYPES`, ti, 0, Infinity);
  check(`${type}: no cars without a mix`, typeCounts(100)[ti], 0, 0);
  check(`${type}: cars of 100 with mix { ${type}: 0.2 } (0.2 / 1.2 of the shares)`, typeCounts(100, { [type]: 0.2 })[ti], 16, 18);
}

console.log(results.join('\n'));
console.log(failures ? `\n${failures} check(s) FAILED` : `\nall ${results.length} checks passed`);
process.exit(failures ? 1 : 0);
