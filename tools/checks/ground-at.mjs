// The game's own ground on a grid: a city's hills with its roads, walks and lots laid (MapWorld headless), for a model
// that has to meet the ground at many points (tools/blender/landmarks/atlanta_ponce_ground.json). Heights in cm.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/ground-at.mjs atlanta x0,z0,x1,z1,cell [more patches] \
//     --terrain=samples/public/atlanta/map/terrain.bin.gz --out=file.json
import fs from 'node:fs';
import { parseArgs, cityWorld } from './lib.mjs';
import { hills } from './hills.mjs';

const args = parseArgs(), [city, ...patches] = args._;
const { world } = await cityWorld(city, undefined, { ground: hills }), o = world.offset || { x: 0, z: 0 };
const out = patches.map((p) => {
  const [x0, z0, x1, z1, cell] = p.split(',').map(Number), nx = Math.round((x1 - x0) / cell) + 1, nz = Math.round((z1 - z0) / cell) + 1, h = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h.push(Math.round((world.getGroundHeight(x0 + i * cell - o.x, z0 + k * cell - o.z) || 0) * 100));
  return { x0, z0, cell, nx, nz, h };
});
fs.writeFileSync(args.out, `${JSON.stringify(out)}\n`);
console.log(patches.length, 'patches,', out.reduce((n, p) => n + p.h.length, 0), 'heights ->', args.out);
process.exit(0);
