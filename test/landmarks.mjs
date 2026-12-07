// The hand-built landmarks of every city that has them (samples/public/<city>/landmarks/, placed by
// samples/shared/city-landmarks.js) against the city's map: each matches map records by name within its footprint
// radius, stands inside the map, has its files, and after the map step (claimLandmarks) no unclaimed record's centre
// is inside a landmark's footprint (the outlines of the records it replaces), while the neighbours stay.
// node test/landmarks.mjs
import fs from 'node:fs';
import { claimLandmarks } from '../samples/shared/city-landmarks.js';
import { pointInRing } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const pub = new URL('../samples/public/', import.meta.url);
const cities = fs.readdirSync(pub).filter((c) => fs.existsSync(new URL(`${c}/landmarks/landmarks.json`, pub)));
check('the cities with landmarks include Atlanta and Chicago', ['atlanta', 'chicago'].every((c) => cities.includes(c)), cities.join(', '));
for (const city of cities) {
  const dir = new URL(`${city}/landmarks/`, pub);
  const manifest = JSON.parse(fs.readFileSync(new URL('landmarks.json', dir), 'utf8'));
  const map = JSON.parse(fs.readFileSync(new URL('../map/city.json', dir), 'utf8'));
  const B = map.buildings.filter((b) => b.p && b.p.length > 2), Bd = map.bounds;
  const own = {};
  for (const [id, L] of Object.entries(manifest.landmarks)) {
    const [ox, oz] = L.origin, names = [].concat(L.replaces.name);
    own[id] = B.filter((b) => names.includes(b.n) && Math.hypot(centre(b.p)[0] - ox, centre(b.p)[1] - oz) <= L.footprint_radius);
    check(`${city} ${id}: matches map records named as it replaces within its radius`, own[id].length >= 1 && names.every((n) => own[id].some((b) => b.n === n)), own[id].length);
    check(`${city} ${id}: origin inside the map`, ox > Bd.minX && ox < Bd.maxX && oz > Bd.minZ && oz < Bd.maxZ, L.origin.join(', '));
    const files = [L.file, ...Object.values(manifest.tiles).flatMap((t) => Object.values(t))];
    check(`${city} ${id}: its files exist`, files.every((f) => fs.existsSync(new URL(f, dir))), files.filter((f) => !fs.existsSync(new URL(f, dir))).join(' '));
  }
  const before = B.filter((b) => !b._lm).length, counts = claimLandmarks(map, manifest);
  for (const [id, fp] of Object.entries(own)) {
    const left = B.filter((b) => !b._lm && fp.some((o) => pointInRing(...centre(b.p), o.p)));
    check(`${city} ${id}: no unclaimed record's centre inside its footprint`, left.length === 0, `${counts[id]} claimed, ${left.length} left`);
  }
  const claimed = before - B.filter((b) => !b._lm).length, sum = Object.values(counts).reduce((s, n) => s + n, 0);
  check(`${city}: only those records are claimed (neighbours stay)`, claimed === sum && sum < 140, `${claimed} of ${B.length}`);
}
process.exit(failures ? 1 : 0);
