// The hand-built landmarks of every city that has them (samples/public/<city>/landmarks/, placed by
// samples/shared/city-landmarks.js) against the city's map: each matches map records by name within its footprint
// radius, stands inside the map, has its files, and after the map step (claimLandmarks) no unclaimed record's centre
// is inside a landmark's footprint (the outlines of the records it replaces, the ring of its site), while the neighbours
// stay. A landmark with a site may have no record at all; one outside city.json stands in Atlanta's suburbs, whose plots
// join the map later (the second claim, city-game.js). No road runs through what a site puts in the car's way.
// The distance-loaded ones (`lazy`): nothing fetched out of range, the nearest first and one at a time, built in small
// steps, hidden again far away, tried again after a failed fetch, whole at once for a jump on the map.
// node test/landmarks.mjs
import { unpackMap } from '../src/world/MapPack.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { claimLandmarks, foundation, lazyLandmarks, standOn } from '../samples/shared/city-landmarks.js';
import { outline } from '../samples/atlanta-drive/metro/architecture/plots.js';
import { pointInRing } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
// the least distance from a road's middle line to a ring, 0 where it runs through
const segments = (p, close) => p.map((q, i) => [q, p[(i + 1) % p.length]]).slice(0, close ? p.length : -1);
const toSegment = ([x, z], [[ax, az], [bx, bz]]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
const side = ([[ax, az], [bx, bz]], [x, z]) => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
const cross = (s, t) => side(s, t[0]) !== side(s, t[1]) && side(t, s[0]) !== side(t, s[1]);
const clear = (road, ring) => Math.min(...segments(road).flatMap((s) => segments(ring, true).map((t) => (cross(s, t) ? 0 : Math.min(toSegment(s[0], t), toSegment(s[1], t), toSegment(t[0], s), toSegment(t[1], s))))));
const pub = new URL('../samples/public/', import.meta.url);
const cities = fs.readdirSync(pub).filter((c) => fs.existsSync(new URL(`${c}/landmarks/landmarks.json`, pub)));
check('the cities with landmarks include Atlanta and Chicago', ['atlanta', 'chicago'].every((c) => cities.includes(c)), cities.join(', '));
{ // on a slope: near the highest ground along the walls or at the entrance's, a foundation only where the ground falls away, facing out and up
  const ring = [[0, 0], [30, 0], [30, 20], [0, 20]], slope = (x) => 10 - x * 0.2, q = standOn([ring], slope);
  check('a landmark on a slope stands at its uphill side, or at its entrance', Math.abs(q.y - 9.5) < 0.8 && q.low === 4 && standOn([ring], slope, [15, 0]).y === 7, `${q.y.toFixed(2)}, lowest ${q.low}`);
  for (const p of [ring, ring.slice().reverse()]) {
    const pos = [], nor = [];
    foundation([p], q.y, slope, 0.1, pos, nor);
    let ok = pos.length > 0, wall = 0;
    for (let i = 0; i < pos.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => pos.slice(i + k, i + k + 3)), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = nor.slice(i, i + 3);
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] <= 0) ok = false;
      if (!m[1]) { wall++; if ((a[0] + b[0] + c[0]) / 3 * m[0] + (a[2] + b[2] + c[2]) / 3 * m[2] < (m[0] < 0 || m[2] < 0 ? -30 : 0)) ok = false; }
    }
    check('its foundation faces out and up', ok && wall === 6, `${wall} wall triangles`);
  }
  const none = [];
  foundation([ring], 5, () => 5, 0.1, none, []);
  check('no foundation on level ground', none.length === 0 && standOn([ring], () => 5).y === 5);
}
{ // the distance-loaded landmarks, on a set made here: a quad each, one group, no levels
  const model = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 9, 0, 0, 9, 9, 0, 0, 9, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    return { prims: [{ geometry: g, material: shared }], lod: { G: 0, C: 1, M: 1, groups: new Float32Array(0), spheres: Float32Array.of(4.5, 4.5, 0, 7), links: Int32Array.of(-1, -1), offsets: Uint32Array.of(0, 6) } };
  };
  const shared = new THREE.MeshBasicMaterial({ name: 'plain' }), asked = [], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
  let clock = 0, fail = 1, cast = 0;
  const set = { read: async (id) => { asked.push(id); if (id === 'c' && fail-- > 0) throw new Error('offline'); return { lod: model(), fresh: [] }; } };
  const L = lazyLandmarks(set, [{ id: 'a', x: 1000, y: 3, z: 0, r: 20, h: 9, lazy: 500 }, { id: 'b', x: 1100, y: 3, z: 0, r: 20, h: 9, lazy: 500 }, { id: 'c', x: -2000, y: 3, z: 0, r: 20, h: 9, lazy: 500 }],
    { scene, now: () => (clock += 0.25), shadows: () => cast++ });
  const frame = async (x) => { camera.position.set(x, 5, 40); camera.lookAt(x + (x < 0 ? -9 : 9), 5, 0); camera.updateMatrixWorld(); L.update(camera.position, camera, 1000); await new Promise((r) => setTimeout(r)); };
  const warn = console.warn; console.warn = () => {};
  for (let i = 0; i < 9; i++) await frame(0);
  check('lazy landmarks: nothing fetched out of range', !asked.length && !scene.children.length && !L.pending);
  await frame(700);
  check('lazy landmarks: the nearest one in range first, one at a time', asked.join() === 'a' && L.pending === 1, asked.join());
  for (let i = 0; i < 9; i++) await frame(700);
  check('lazy landmarks: then the next, both in the scene on the loaded material, their shadows told', asked.join() === 'a,b' && scene.children.length === 2 && scene.children.every((g) => g.children[0].material === shared) && cast === 2 && !L.pending, asked.join());
  const at = new THREE.Box3().setFromBufferAttribute(L.marks[0].batch.slots[0].mesh.geometry.attributes.position);
  check('lazy landmarks: at their place on the ground', at.min.x === 1000 && at.min.y === 3 && scene.children.every((g) => g.visible));
  await frame(0);
  check('lazy landmarks: hidden past their range, kept', scene.children.every((g) => !g.visible) && L.marks[0].batch);
  await frame(-1900); await frame(-1900); clock += 100;
  await frame(-1900);
  check('lazy landmarks: a failed fetch waits', asked.filter((id) => id === 'c').length === 1 && !L.pending);
  clock += 1e4;
  for (let i = 0; i < 9; i++) await frame(-1900);
  check('lazy landmarks: and is tried again', asked.filter((id) => id === 'c').length === 2 && L.marks[2].batch);
  const J = lazyLandmarks(set, [{ id: 'a', x: 0, y: 0, z: 0, r: 20, h: 9, lazy: 500 }], { scene: new THREE.Scene() });
  await J.prewarm(9000, 0); const none = !J.marks[0].batch;
  await J.prewarm(100, 0);
  check('lazy landmarks: a jump loads what stands there, without frames', none && !!J.marks[0].batch && !J.pending);
  console.warn = warn;
}
for (const city of cities) {
  const dir = new URL(`${city}/landmarks/`, pub);
  const manifest = JSON.parse(fs.readFileSync(new URL('landmarks.json', dir), 'utf8'));
  const map = JSON.parse(fs.readFileSync(new URL('../map/city.json', dir), 'utf8'));
  const B = map.buildings.filter((b) => b.p && b.p.length > 2);
  const suburbs = new URL('../map/metro.json.gz', dir), metro = fs.existsSync(suburbs) ? unpackMap(JSON.parse(zlib.gunzipSync(fs.readFileSync(suburbs)))) : null;
  const inside = ([x, z], b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
  const own = {};
  for (const [id, L] of Object.entries(manifest.landmarks)) {
    const [ox, oz] = L.origin, names = [].concat(L.replaces.name), out = !inside(L.origin, map.bounds);
    own[id] = B.filter((b) => names.includes(b.n) && Math.hypot(centre(b.p)[0] - ox, centre(b.p)[1] - oz) <= L.footprint_radius);
    if (names.length || !L.site) check(`${city} ${id}: matches map records named as it replaces within its radius`, own[id].length >= 1 && names.every((n) => own[id].some((b) => b.n === n)), own[id].length);
    check(`${city} ${id}: origin inside the map`, !out || (metro && L.site && inside(L.origin, metro.bounds)), L.origin.join(', '));
    if (L.signs) { // the boards of its shops: each asks for a brand the city's atlas has a sign of, of the board's kind
      const atlas = JSON.parse(fs.readFileSync(new URL('../signs/signs.json', dir), 'utf8')), cell = { front: ['front', 'brand'], wall: ['brand'], flag: ['flag', 'brand'], tall: ['neonv', 'brand'] };
      const lost = L.signs.filter(([, , , , , , , kind, who]) => !atlas.brands.some((b) => b.id === who) || !cell[kind]?.some((c) => atlas.cells[`${c}:${who}`]));
      check(`${city} ${id}: every board has a name the sign atlas can letter`, L.signs.length > 0 && !lost.length, lost.length ? [...new Set(lost.map((s) => `${s[7]} ${s[8]}`))].join(', ') : `${L.signs.length} boards, ${new Set(L.signs.map((s) => s[8])).size} names`);
    }
    if (L.site) {
      const { ring, solid } = L.site, roads = map.roads.concat(metro ? metro.roads : []);
      check(`${city} ${id}: its site is a ring round its origin with solids of a height`, ring.length > 2 && solid.length && solid.every((s) => s.p.length > 2 && s.h > 0 && s.h <= L.height), solid.map((s) => s.h).join(', '));
      const hung = solid.filter((s) => s.from !== undefined), stand = solid.filter((s) => s.from === undefined); // (a deck over a street hangs: a lorry's height and more under it)
      const near = Math.min(...roads.filter((r) => !/footway|steps|cycleway|service|pedestrian/.test(r.c)).map((r) => Math.min(...stand.map((s) => clear(r.p, s.p)))));
      check(`${city} ${id}: no street runs through or against its solids`, near > 5, `${near.toFixed(1)} m to the nearest middle line`);
      if (hung.length) check(`${city} ${id}: what hangs over a street clears it`, hung.every((s) => s.from > 4.5 && s.from < s.h), hung.map((s) => `${s.from} m`).join(', '));
    }
    const files = [L.file, ...Object.values(manifest.tiles).flatMap((t) => Object.values(t))];
    check(`${city} ${id}: its files exist`, files.every((f) => fs.existsSync(new URL(f, dir))), files.filter((f) => !fs.existsSync(new URL(f, dir))).join(' '));
  }
  if (manifest.phone) { // the phones' file: every landmark's mid and far level, no near one, in the bytes the manifest says
    const glb = fs.readFileSync(new URL(manifest.phone.file, dir)), js = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
    const has = js.nodes.map((n) => n.name).filter(Boolean).sort(), want = Object.values(manifest.landmarks).flatMap((L) => [L.nodes.mid, L.nodes.far]).sort();
    const all = Object.values(manifest.landmarks).reduce((s, L) => s + L.bytes, 0);
    check(`${city}: its phone file holds every landmark's mid and far level and nothing else`, has.join() === want.join() && glb.length === manifest.phone.bytes && glb.length < all / 2, `${has.length} levels, ${glb.length} bytes of ${all}`);
  }
  const before = B.filter((b) => !b._lm).length, counts = claimLandmarks(map, manifest);
  for (const [id, fp] of Object.entries(own)) {
    const { site } = manifest.landmarks[id], rings = fp.map((o) => o.p).concat(site ? [site.ring] : []);
    const left = B.filter((b) => !b._lm && rings.some((p) => pointInRing(...centre(b.p), p)));
    check(`${city} ${id}: no unclaimed record's centre inside its footprint`, left.length === 0, `${counts[id]} claimed, ${left.length} left`);
  }
  const claimed = before - B.filter((b) => !b._lm).length, sum = Object.values(counts).reduce((s, n) => s + n, 0);
  check(`${city}: only those records are claimed (neighbours stay)`, claimed === sum && sum < 170, `${claimed} of ${B.length}`);
  // the sites join the map as solids once, however often it is claimed; then the suburbs' plots under them
  const sites = Object.entries(manifest.landmarks).filter(([, L]) => L.site), solids = () => map.buildings.filter((b) => b.solid).length;
  const wanted = sites.reduce((n, [, L]) => n + L.site.solid.length, 0);
  if (!sites.length) continue;
  const plots = metro ? [...metro.plots, ...(metro.infill || []), ...(metro.edgeLots || [])].map(([x, z, w, d, angle, h]) => ({ p: outline(x, z, w, d, angle), h })) : [];
  map.buildings.push(...plots);
  const again = claimLandmarks(map, manifest);
  check(`${city}: the solids of ${sites.length} sites are in the map once`, solids() === wanted, `${solids()} of ${wanted}`);
  for (const [id, L] of sites) {
    const left = plots.filter((b) => !b._lm && pointInRing(...centre(b.p), L.site.ring));
    check(`${city} ${id}: no plot left on its site`, left.length === 0, `${again[id]} claimed`);
  }
}
process.exit(failures ? 1 : 0);
