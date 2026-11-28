// The street level (world/Storefronts.js, world/Signage.js), headless on the procedural city:
//   - the plugin joins MapWorld (world.storefronts), plans tiles of building centroids, builds the near ones: shop
//     fronts, lobbies, doors, signs; one mesh per tile, finite, packed attributes (i8 normals, u8 colours / aMat,
//     f16 aux), within a triangle budget per building; deterministic (two worlds, the same bytes);
//   - the tiles are wanted near the camera and not far away or high above it;
//   - at night the nearest lit fronts are lights after the lamps of the world's ClusteredLights, none by day; `skip`;
//   - map points: POIs next to a wall make shops there (their category's interior, real names on the signs), main
//     entrances make lobbies; points given in the bake frame are found and moved;
//   - signCategory and the sign atlas's slots (layout, real names, blades, plaques);
//   - the buildings themselves are untouched: the same building meshes with and without the plugin.
// Run: node --import ./test/helpers/dom-shim.mjs test/storefronts.mjs
import * as THREE from 'three';
import { MapWorld, storefronts, buildShopSignAtlas, signCategory, SIGN_CATEGORIES, SHOP_SIGNS, NAMED_SLOTS, INTERIOR, PAT, TileStreamer } from '@vibe/engine/world';
import { hashBuildingMeshes } from './helpers/building-hash.mjs';

const out = console.log.bind(console);
let failures = 0, checks = 0;
const ok = (cond, name, detail = '') => { checks++; if (!cond) { failures++; out(`FAIL  ${name}${detail ? '  ' + detail : ''}`); } };
for (const k of ['info', 'log', 'warn']) console[k] = () => {};

const load = async (o = {}) => {
  const w = new MapWorld({
    scene: new THREE.Scene(), renderer: null, forceProcedural: true, traffic: false, streaming: false,
    buildings: { style: { storeProb: { prewar: 0.9, other: 0.7, curtain: 0.4 }, storeDressing: false } },
    plugins: o.plugin === false ? [] : [storefronts({ radius: 200, ...(o.sf || {}) })], ...(o.world || {}),
  });
  await w.load(() => {});
  return w;
};

// ---------------------------------------------------------------- the atlas and the categories
{
  const a = buildShopSignAtlas({ size: 1024, names: [{ name: 'Joe\'s Diner', cat: 'food' }, { name: 'Joe\'s Diner', cat: 'food' }, { name: 'Corner Books', cat: 'books' }] });
  ok(a.size === 1024 && a.invented === SIGN_CATEGORIES.reduce((n, c) => n + SHOP_SIGNS[c].length, 0) && a.invented <= 36, 'atlas: every invented fascia has a cell', `${a.invented}`);
  ok(a.realNames === 2 && a.named('Joe\'s Diner') && a.named('Corner Books') && !a.named('Nowhere'), 'atlas: real names (deduplicated) get cells, unknown ones none');
  const all = [...SIGN_CATEGORIES.map((c) => a.fascia(c, 0.99)), a.named('Corner Books'), a.blade('HOTEL'), a.blade('PARKING'), a.plaque(0), a.plaque(0.99)];
  ok(all.every((s) => s && s.uv.every((v) => v >= 0 && v <= 1) && s.uv[2] > s.uv[0] && s.uv[3] > s.uv[1]), 'atlas: slots are inside the texture, v up');
  const many = buildShopSignAtlas({ size: 2048, names: Array.from({ length: 80 }, (_, i) => ({ name: `Shop ${i}`, cat: 'general' })) });
  ok(many.realNames === NAMED_SLOTS && many.named('Shop 0') && !many.named(`Shop ${NAMED_SLOTS}`), 'atlas: real names up to NAMED_SLOTS, nearest (first) first');
  ok(signCategory({ k: 'amenity', v: 'restaurant' }) === 'food' && signCategory({ k: 'amenity', v: 'cafe' }) === 'cafe' && signCategory({ k: 'amenity', v: 'pub' }) === 'bar'
    && signCategory({ k: 'shop', v: 'convenience' }) === 'grocery' && signCategory({ k: 'shop', v: 'hairdresser' }) === 'salon' && signCategory({ k: 'office', v: 'company' }) === 'office'
    && signCategory({ k: 'tourism', v: 'hotel' }) === 'hotel' && signCategory({ k: 'shop', v: 'zzz' }) === 'general', 'signCategory: POI tags to categories');
}

// ---------------------------------------------------------------- the plugin on the procedural city
const w1 = await load();
const sf = w1.storefronts;
ok(sf && sf.group && sf.group.parent === w1.group && sf.tiles.length > 10, 'plugin: world.storefronts, its group in the world, tiles planned', `${sf && sf.tiles.length}`);
const n1 = sf.buildNear(0, 0, 200);
const st = sf.stats();
ok(n1 > 0 && st.built > 0 && st.tris > 2000, 'buildNear: tiles built with geometry', JSON.stringify(st));
ok(st.counts.shops > 5 && st.counts.signs > 5 && st.counts.lobbies + st.counts.doors > 0, 'buildNear: shops with signs, lobbies or doors', JSON.stringify(st.counts));
let finite = true, packed = true, meshes = 0, perShop = 0, glassV = 0, signV = 0;
for (const t of sf.tiles) {
  if (!t.mesh) continue;
  meshes++;
  const g = t.mesh.geometry;
  for (const v of g.attributes.position.array) if (!Number.isFinite(v)) finite = false;
  packed = packed && g.attributes.normal.array instanceof Int8Array && g.attributes.color.array instanceof Uint8Array && g.attributes.aMat.array instanceof Uint8Array && g.attributes.aAux.isFloat16BufferAttribute;
  ok(t.mesh.material === sf.material && !t.mesh.castShadow && t.mesh.receiveShadow, 'tiles: one shared material, no shadow casting');
  const M = g.attributes.aMat.array;
  for (let i = 3; i < M.length; i += 4) { if (M[i] === PAT.GLASS) glassV++; if (M[i] === PAT.SIGN) signV++; }
}
perShop = st.tris / Math.max(1, st.counts.shops + st.counts.closed + st.counts.lease + st.counts.lobbies);
ok(finite && packed && meshes === st.built, 'tiles: finite, packed attributes, one mesh per built tile');
ok(glassV > 0 && signV > 0, 'tiles: shop glass and sign quads present', `${glassV} ${signV}`);
ok(perShop < 900, 'budget: triangles per shop front / lobby', perShop.toFixed(0));
// deterministic
const w2 = await load();
w2.storefronts.buildNear(0, 0, 200);
const hashOf = (s) => { let h = 2166136261; for (const t of s.tiles) if (t.mesh) for (const k of ['position', 'color', 'aMat', 'aAux']) { const a = t.mesh.geometry.attributes[k].array, b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i += 7) h = Math.imul(h ^ b[i], 16777619); } return h >>> 0; };
ok(hashOf(sf) === hashOf(w2.storefronts), 'deterministic: two worlds build the same bytes');
// the buildings are untouched by the plugin
const w0 = await load({ plugin: false });
ok(hashBuildingMeshes(w0.group).hash === hashBuildingMeshes(w1.group).hash, 'buildings: the same building meshes with and without the plugin');

// ---------------------------------------------------------------- streaming: wanted near the camera only
{
  const L = sf.layer, t = sf.tiles[0], view = { x: (t.minX + t.maxX) / 2, y: 2, z: (t.minZ + t.maxZ) / 2, h: 1.7 };
  ok(L.want(t, view, sf.streamer, view.x, view.z) === 1, 'streaming: the tile under the camera is wanted');
  ok(L.want(t, { ...view, x: view.x + 2000 }, sf.streamer, view.x + 2000, view.z) === 0, 'streaming: a tile 2 km away is not');
  ok(L.want({ ...t, level: 0 }, { ...view, h: 400 }, sf.streamer, view.x, view.z) === 0, 'streaming: not from 400 m up');
  ok(TileStreamer.rectDist(t, view.x, view.z) === 0 && !sf.busy, 'streaming: idle after buildNear');
  // the plugin's update drives its own streamer: far away, the tiles are freed
  for (let k = 0; k < 4; k++) w1.update(0.1, new THREE.Vector3(5000, 2, 5000));
  ok(sf.stats().built === 0, 'streaming: tiles freed when the camera leaves', JSON.stringify(sf.stats().built));
  for (let k = 0; k < 60 && (k < 2 || sf.busy); k++) w1.update(0.1, new THREE.Vector3(0, 2, 0));
  ok(sf.stats().built > 0, 'streaming: built again round the camera');
}

// ---------------------------------------------------------------- night: shop light after the lamps; skip
{
  const set = [];
  const cl = { count: 5, maxLights: 64, setLight: (i, x, y, z, r, cr, cg, cb) => { set.push(i); ok([x, y, z, r, cr, cg, cb].every(Number.isFinite), 'lights: finite'); } };
  const fakeWorld = { clustered: cl, props: { lightPool: { mode: 'clustered', pushed: 5 } }, atmo: { darkness: 1, windowGlow: 1 }, getGroundHeight: () => 0 };
  sf.buildNear(0, 0, 200);
  sf.update(0.016, new THREE.Vector3(0, 2, 0), 1, fakeWorld);
  ok(cl.count > 5 && cl.count <= 5 + sf.o.lights && set.length && Math.min(...set) === 5, 'lights: lit fronts appended after the lamps at night', `${cl.count}`);
  sf.update(0.016, new THREE.Vector3(0, 2, 0), 1, fakeWorld);
  ok(cl.count <= 5 + sf.o.lights, 'lights: no growth from frame to frame', `${cl.count}`);
  fakeWorld.atmo.darkness = 0; fakeWorld.atmo.windowGlow = 0;
  sf.update(0.016, new THREE.Vector3(0, 2, 0), 0, fakeWorld);
  ok(cl.count === 5 && sf.material.userData.uniforms.uNight.value === 0, 'lights: none by day', `${cl.count}`);
  const ws = await load({ sf: { skip: () => true } });
  ok(ws.storefronts.tiles.length === 0, 'skip: a game can keep buildings to itself');
}

// ---------------------------------------------------------------- the facade grammar (style.grammar): fronts between its piers
{
  const wg = new MapWorld({ scene: new THREE.Scene(), renderer: null, forceProcedural: true, traffic: false, streaming: false,
    buildings: { style: { storeProb: { prewar: 0.9, other: 0.7, curtain: 0.4 }, storeDressing: false, grammar: true } }, plugins: [storefronts({ radius: 200 })] });
  await wg.load(() => {});
  wg.storefronts.buildNear(0, 0, 200);
  const sg = wg.storefronts.stats();
  ok(sg.tris > 2000 && sg.counts.shops > 5, 'grammar: shop fronts on the grammar\'s ground floors', JSON.stringify(sg.counts));
}

// ---------------------------------------------------------------- map points
{
  // POIs on street walls (bake frame), a main entrance on one: shops there, the real name on a sign
  const probe = await load({ plugin: false });
  const off = probe.offset, pois = [], ents = [];
  let k = 0;
  for (const b of probe.data.buildings) {
    if (!b || b.lod || !b.p || b.p.length < 3 || k > 60) continue;
    const c = b.p.reduce((a, q) => [a[0] + q[0] / b.p.length, a[1] + q[1] / b.p.length], [0, 0]);
    if (Math.hypot(c[0], c[1]) > 150) continue;
    const q = b.p[0], q2 = b.p[1];
    pois.push({ x: (q[0] + q2[0]) / 2 + off.x, z: (q[1] + q2[1]) / 2 + off.z, k: 'amenity', v: 'cafe', n: `Test Cafe ${k}` });
    if (k % 4 === 0) ents.push([c[0] + off.x, c[1] + off.z, 1]);
    k++;
  }
  const w = new MapWorld({
    scene: new THREE.Scene(), renderer: null, forceProcedural: true, traffic: false, streaming: false,
    buildings: { style: { storeProb: { prewar: 0, other: 0, curtain: 0 }, storeDressing: false } },
    plugins: [storefronts({ radius: 200 })],
  });
  // procedural data is generated inside load(): add the points through a beforeBuildings plugin (bake frame)
  w.plugins.unshift({ name: 'pts', beforeBuildings: (ctx) => { ctx.data.pois = pois; ctx.data.entrances = ents; } });
  await w.load(() => {});
  const s = w.storefronts;
  ok(s.points.pois === pois.length && s.points.entrances === ents.length && s.points.frame === 'bake', 'points: read from the data, the bake frame detected', JSON.stringify(s.points));
  ok(s.atlas.realNames > 0 && s.atlas.named('Test Cafe 0'), 'points: real names in the atlas');
  s.buildNear(0, 0, 200);
  const c = s.stats().counts;
  ok(c.shops > 0 && c.signs > 0, 'points: shops where the POIs are (no style shops in this city)', JSON.stringify(c));
  ok(c.lobbies + c.doors > 0, 'points: lobbies / doors at the entrances', JSON.stringify(c));
  // the cafe interior shows behind their glass
  let cafe = 0;
  for (const t of s.tiles) if (t.mesh) { const M = t.mesh.geometry.attributes.aMat.array, A = t.mesh.geometry.attributes.aAux.array; for (let i = 0; i < M.length / 4; i++) if (M[i * 4 + 3] === PAT.GLASS && Math.floor(THREE.DataUtils.fromHalfFloat(A[i * 4 + 3]) + 0.001) === INTERIOR.CAFE) cafe++; }
  ok(cafe > 0, 'points: cafe interiors behind the POI shops\' glass', `${cafe}`);
}

out(failures ? `\n${failures} of ${checks} storefront check(s) FAILED` : `All ${checks} storefront checks passed.`);
process.exit(failures ? 1 : 0);
