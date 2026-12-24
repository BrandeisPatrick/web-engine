// node test/city-area.mjs
// Phones build only the area round the car (samples/shared/travel/area.js) on a baked city: which devices do and how
// large it is, the regions downloaded against the whole map, that the area holds every road and building the whole map
// has in its box, a picked start, a checkpoint, and a route from inside the area to a place far outside it.
import './helpers/dom-shim.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { splitMap } from '../tools/split-map.mjs';
import { resolveQuality } from '../src/core/Quality.js';
import { phoneArea, areaDrive, openArea, AREA } from '../samples/shared/travel/area.js';
import { RouteGuide } from '../samples/shared/travel/routes.js';

const env = { userAgent: 'Android', maxTouchPoints: 5, coarse: true }, mac = { userAgent: 'Macintosh Chrome/149', maxTouchPoints: 0, coarse: false, hardwareConcurrency: 10 };
const pick = (e, extra = {}, more = {}) => { const q = resolveQuality({ env: e, search: '', contextLosses: 0, ...extra }); return { q, a: phoneArea(q, { env: e, coarse: e.coarse, saved: null, ...more }) }; };
assert.equal(pick(mac).a, null, 'a computer builds the whole map');
assert.equal(pick(mac, { search: '?quality=mobile' }).a, null, '?quality=mobile on a computer: the phone tier over the whole map');
assert.equal(pick(env).a.reach, AREA.reach);
const as = pick(mac, {}, { phone: true });
assert.ok(as.a.reach === AREA.reach && as.q.tier === 'mobile', '?phone: an Android phone\'s area on a computer');
const iphone = pick({ ...env, userAgent: 'iPhone' }), crash = pick(env, { crashed: true });
assert.ok(iphone.a.small && iphone.a.reach < AREA.reach && crash.a.retry && crash.a.reach < iphone.a.reach && crash.q.settings.world.trafficHd === false);
assert.equal(pick(env, {}, { saved: { small: true } }).a.reach, iphone.a.reach, 'the next area is as small');
assert.equal(pick(env, {}, { sizes: { reach: 3000, small: { reach: 1500 } } }).a.reach, 3000);

// Atlanta's core stands for any city: 5.4 x 5.9 km with an outline and starts
const city = JSON.parse(readFileSync(new URL('../samples/public/atlanta/map/city.json', import.meta.url)));
const { index, regions } = splitMap(city, { far: false }), size = (t) => gzipSync(t).length;
assert.ok(!index.far && splitMap(city).index.far.x.length > 4000);
let got = 0;
globalThis.fetch = async (url) => {
  const key = /regions\/(.+)\.json\.gz$/.exec(url)?.[1], text = key ? regions.get(key) : /\/area\/index\.json\.gz$/.test(url) ? JSON.stringify(index) : null;
  assert.ok(text, url);
  got += size(text);
  const z = gzipSync(text);
  return { ok: true, status: 200, arrayBuffer: async () => z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) };
};
const area = { ...AREA.small, reach: 1000 }, open = async (drive, start, at = { x: 0, z: 0, heading: 0 }) => ({ at, map: await openArea('/atlanta/map/area/index.json', drive, { at, start }) });
const drive = areaDrive({}, { key: 'k', saved: null, area }), { map, at } = await open(drive);
const B = map.bounds, inBox = (p) => p[0] >= B.minX && p[0] <= B.maxX && p[1] >= B.minZ && p[1] <= B.maxZ;
assert.ok(got < 0.8 * size(JSON.stringify(city)), `${got} bytes of ${size(JSON.stringify(city))}`);
for (const k of ['roads', 'buildings', 'trees', 'signals']) {
  const has = new Set(map[k].map((v) => JSON.stringify(v))), want = city[k].filter((v) => (Array.isArray(v) ? inBox(v) : v.p.some(inBox)));
  assert.ok(want.length > 20 && want.every((v) => has.has(JSON.stringify(v))), `${k}: all ${want.length} in the box`);
  assert.ok(map[k].length < city[k].length);
}
assert.deepEqual(map.charted, city.charted);
assert.equal(map.starts.length, city.starts.length);
assert.ok(map.ends.every((e) => inBox(e.p)));
const kb = (got / 1024).toFixed(0);
const main = (r) => /^(motorway|trunk|primary)$/.test(r.c);
assert.equal(drive.roads.filter(main).length, city.roads.filter(main).length, 'the overview has every main road of the city');
assert.deepEqual([at.x, at.z], [0, 0]);

const start = city.starts.at(-1), picked = await open(areaDrive({}, { key: 'k', saved: null, area }), start.name.toLowerCase().replaceAll(' ', '-'));
assert.deepEqual([picked.at.x, picked.at.z, picked.at.heading, picked.at.name], [start.p[0], start.p[1], start.h, start.name]);
globalThis.location = { href: 'x' };
const saved = { at: Date.now(), url: 'x', x: 900, z: -700, heading: 1, y: 0, hours: 12 }, params = new URLSearchParams('start=nowhere&t=1');
const on = areaDrive({ params }, { key: 'k', saved, area }), next = await open(on, 'nowhere');
assert.ok(on.resume && next.at.x === 900 && next.at.z === -700 && next.at.heading === 1 && !params.has('start'));
assert.equal(areaDrive({ params }, { key: 'k', saved: { ...saved, at: saved.at - 3e5 }, area }).resume, null, 'an old checkpoint is not taken');

const far = city.starts.reduce((a, s) => (Math.hypot(...s.p) > Math.hypot(...a.p) ? s : a)), guide = new RouteGuide(drive.roads);
guide.select(far);
const r = guide.from(0, 0, 0, 0);
assert.ok(!inBox(far.p) && r && r.distance > Math.hypot(...far.p) * 0.9, 'a route to a start outside the area');
console.log(`PASS  the area round the car: ${kb} KB of map, ${map.roads.length} of ${city.roads.length} roads, every feature in the box, starts, checkpoint, route ${(r.distance / 1000).toFixed(1)} km`);
