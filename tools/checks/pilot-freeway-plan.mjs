// What the pilot's freeway dressing places, as data (no browser): Atlanta built with roads.viaduct and roadside.dressed,
// every roadside piece in a box (bake frame) whose name matches, the counts, and the piers standing in a carriageway.
//   node --import ./test/helpers/dom-shim.mjs tools/checks/pilot-freeway-plan.mjs '[880,1200,-40,760]' 'gantry-panel|sign-wide|light'
import { readFileSync } from 'node:fs';
import { parseRoadsideKit } from '@vibe/engine/world';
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
