// The hand-built landmarks of every city that has them (samples/public/<city>/landmarks/, placed by
// samples/shared/city-landmarks.js) against the city's map: each matches map records by name within its footprint
// radius, stands inside the map, has its files, and after the map step (claimLandmarks) no unclaimed record's centre
// is inside a landmark's footprint (the outlines of the records it replaces, the ring of its site), while the neighbours
// stay. A landmark with a site may have no record at all; one outside city.json stands in Atlanta's suburbs, whose plots
// join the map later (the second claim, city-game.js). No road runs through what a site puts in the car's way.
// node test/landmarks.mjs
import { unpackMap } from '../src/world/MapPack.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { claimLandmarks, foundation, standOn } from '../samples/shared/city-landmarks.js';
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
    if (L.site) {
      const { ring, solid } = L.site, roads = map.roads.concat(metro ? metro.roads : []);
      check(`${city} ${id}: its site is a ring round its origin with solids of a height`, ring.length > 2 && solid.length && solid.every((s) => s.p.length > 2 && s.h > 0 && s.h <= L.height), solid.map((s) => s.h).join(', '));
      const near = Math.min(...roads.filter((r) => !/footway|steps|cycleway|service|pedestrian/.test(r.c)).map((r) => Math.min(...solid.map((s) => clear(r.p, s.p)))));
      check(`${city} ${id}: no street runs through or against its solids`, near > 5, `${near.toFixed(1)} m to the nearest middle line`);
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
