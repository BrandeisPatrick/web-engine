// What the pilot's freeway dressing places, as data (no browser): Atlanta built with roads.viaduct and roadside.dressed,
// every roadside piece in a box (bake frame) whose name matches, the counts, and the piers standing in a carriageway.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/pilot-freeway-plan.mjs '[880,1200,-40,760]' 'gantry-panel|sign-wide|light'
import { readFileSync } from 'node:fs';
import { BRIDGE, parseRoadsideKit } from '@vibe/engine/world';
import { cityWorld } from './lib.mjs';
const log = console.log; for (const k of ['info', 'log', 'warn']) console[k] = () => {};
const file = (p) => { const b = readFileSync('samples/public/' + p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const kit = await parseRoadsideKit({ hero: file('roadside/kit-hero.glb'), mid: file('roadside/kit.glb') });
const { world } = await cityWorld('atlanta', undefined, { pilot: true, roadside: { kit, dressed: true } });
const o = world.offset, box = JSON.parse(process.argv[2] || '[880,1200,-40,760]'), re = new RegExp(process.argv[3] || '.');
for (const it of world.roadside.plan.items) { const bx = it.x + o.x, bz = it.z + o.z; if (bx > box[0] && bx < box[1] && bz > box[2] && bz < box[3] && re.test(it.p)) log(it.p, bx.toFixed(1), bz.toFixed(1), 'y', it.y.toFixed(2), 'yaw', it.yaw.toFixed(2), it.face || ''); }
log('counts', JSON.stringify(world.roadside.counts));
const net = world.net, bad = [];
for (const b of net.piers) {
  const x = (b[0] + b[2]) / 2, z = (b[4] + b[5]) / 2, r = (b[2] - b[0]) / 2;
  if (b[1] > net.gh(x, z)) continue;
  net.segHash.forEachNear(x, z, r, (sg, t, lat) => { if (Math.abs(lat) < sg.hw + r - 0.05 && !sg.zone) bad.push(`${sg.road.r.n || sg.road.st.cls} at ${(x + o.x).toFixed(0)},${(z + o.z).toFixed(0)}`); });
}
log('piers in a carriageway (viaduct on):', bad.length, bad.slice(0, 5).join('; '));

// Keep the integration checks independent of the requested print filter.
const dobbs = net.roads.filter((road) => road.src.keepDeck);
const fort = world.roadside.plan.items.filter((it) => it.face === 'exit:Fort Street Northeast:1' && it.x + o.x > 1080);
if (dobbs.length !== 2 || dobbs.some((road) => !road.bridge || !road.hs || Math.min(...road.hs) < 5)) throw Error('Both Dobbs spans must clear the street');
if (fort.length < 2) throw Error('Missing advance or exit panel for Fort Street');
if (bad.length) throw Error('A pier blocks a carriageway');

// Test the printed face itself against the surveyed deck edges, independently of the layout
// algorithm. The two ends matter on Ellis and Andrew Young where the bridges cross at an angle.
const signs = world.roadside.plan.items.filter(it => it.stand && it.x + o.x >= 880 && it.x + o.x <= 1200 &&
  it.z + o.z >= -40 && it.z + o.z <= 760);
if (signs.length < 11) throw Error('Missing bridge-mounted guide signs');
let nearest = Infinity, worst = 0;
for (const it of signs) {
  const { W, bottom_y, face_z } = kit.pieces[it.p].meta, s = Math.sin(it.yaw), c = Math.cos(it.yaw);
  const roadHeight = it.y + bottom_y + BRIDGE.depth.other - 0.05;
  const edges = [];
  for (const { q, ha, hb } of net.deckHash.segs) {
    if (!q || Math.min(ha, hb) > roadHeight + 0.6 || Math.max(ha, hb) < roadHeight - 0.6) continue;
    for (const i of [0, 1]) edges.push([q[i], q[i + 2]]);
  }
  const gap = (u, back) => {
    const x = it.x + c * u + s * (face_z - back), z = it.z - s * u + c * (face_z - back);
    let d = Infinity;
    for (const [[ax, az], [bx, bz]] of edges) {
      const dx = bx - ax, dz = bz - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return d - BRIDGE.barrier[0];
  };
  for (const t of [0, 0.173, 0.5, 0.827, 1]) {
    const u = (t - 0.5) * W, clearance = gap(u, 0);
    nearest = Math.min(nearest, clearance);
    if (!(clearance >= 0.4)) throw Error(it.face + ' face too close to a parapet at ' + t + ', gap ' + clearance);
    if (t !== 0.173 && t !== 0.827) continue;
    const depth = it.stand[t < 0.5 ? 0 : 1], error = gap(u, depth);
    worst = Math.max(worst, Math.abs(error));
    if (!(depth >= 0.4 && Math.abs(error) < 0.025)) throw Error(it.face + ' unsupported bracket at ' + t + ', gap ' + error);
  }
}
log(signs.length, 'mounted panels, minimum clearance', nearest.toFixed(3), 'm, largest bracket offset', worst.toFixed(3), 'm');

// The southbound lane below Ellis turns up toward the viaduct. A sharp joint
// under the deck used to bottom the pickup at 22 m/s. Follow both wheel tracks.
const dx = 19 / 52, norm = Math.hypot(1, dx);
let maxChange = 0;
for (const wheel of [-0.85, 0.85]) {
  const height = (d) => {
    const x = 1028 + (dx * d + wheel) / norm, z = 165 + (d - dx * wheel) / norm;
    return world.getGroundHeight(x - o.x, z - o.z, -5, 1.6);
  };
  for (let d = 5; d < 47; d += 0.5) {
    maxChange = Math.max(maxChange, Math.abs(height(d + 4) - 2 * height(d) + height(d - 4)) / 4);
  }
}
log('Ellis to Dobbs, largest grade change across the wheelbase', (100 * maxChange).toFixed(2), '%');
if (!(maxChange < 0.05)) throw Error('Abrupt change of grade at the southbound viaduct approach');
