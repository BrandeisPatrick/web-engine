// Atlanta's hand-built landmarks (samples/public/atlanta/landmarks/, placed by samples/shared/city-landmarks.js) against
// its map: each matches map records by name within its footprint radius, stands inside the map, has its files, and
// after the map step (claimLandmarks) no unclaimed record's centre is inside a landmark's footprint (the outlines of
// the records it replaces), while the neighbours stay. node test/landmarks.mjs
import fs from 'node:fs';
import { claimLandmarks } from '../samples/shared/city-landmarks.js';
import { pointInRing } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const dir = new URL('../samples/public/atlanta/landmarks/', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('landmarks.json', dir), 'utf8'));
const map = JSON.parse(fs.readFileSync(new URL('../map/city.json', dir), 'utf8'));
const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const B = map.buildings.filter((b) => b.p && b.p.length > 2), Bd = map.bounds;
const own = {};
for (const [id, L] of Object.entries(manifest.landmarks)) {
  const [ox, oz] = L.origin;
  own[id] = B.filter((b) => b.n === L.replaces.name && Math.hypot(centre(b.p)[0] - ox, centre(b.p)[1] - oz) <= L.footprint_radius);
  check(`${id}: matches map records named as it replaces within its radius`, own[id].length >= 1, own[id].length);
  check(`${id}: origin inside the map`, ox > Bd.minX && ox < Bd.maxX && oz > Bd.minZ && oz < Bd.maxZ, L.origin.join(', '));
  const files = [L.file, ...Object.values(manifest.tiles).flatMap((t) => Object.values(t))];
  check(`${id}: its files exist`, files.every((f) => fs.existsSync(new URL(f, dir))), files.filter((f) => !fs.existsSync(new URL(f, dir))).join(' '));
}
const before = B.filter((b) => !b._lm).length, counts = claimLandmarks(map, manifest);
for (const [id, fp] of Object.entries(own)) {
  const left = B.filter((b) => !b._lm && fp.some((o) => pointInRing(...centre(b.p), o.p)));
  check(`${id}: no unclaimed record's centre inside its footprint`, left.length === 0, `${counts[id]} claimed, ${left.length} left`);
}
const claimed = before - B.filter((b) => !b._lm).length, sum = Object.values(counts).reduce((s, n) => s + n, 0);
check('only those records are claimed (neighbours stay)', claimed === sum && sum < 140, `${claimed} of ${B.length}`);
process.exit(failures ? 1 : 0);
