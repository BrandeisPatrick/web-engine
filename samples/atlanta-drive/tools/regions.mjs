// The metro map cut for a phone, which builds only the area round the car: every road, start and outline in one file
// (routes and the overview need them all), the lots, shop fronts and beds in squares of LOTS m, of which it fetches
// the ones near the car (samples/atlanta-drive/metro/regions.js). vite.config.js serves and builds the files from
// metro.json.gz and lots.json.gz; none of them is committed.
//
//   cutMetro(metro, city) -> Map name -> text: `roads.json`, `<i>_<j>.json` and `city.json`, the downtown map less UNREAD
import { packMap } from '@vibe/engine/world';
import { LISTS, LOTS, RINGS, lotKey } from '../metro/regions.js';

// Layers of the downtown map that a phone's area has no use for: the land use is read by the verge, which it leaves out
// (metro/index.js), the facilities by nothing in the game yet.
const UNREAD = ['uses', 'pois', 'grounds', 'stations', 'platforms'];

/** A road as a phone gets it: to the decimetre between its junctions, but for the decks. An eighth of its bytes. */
export const coarse = (r) => (r.b ? r : { ...r, p: r.p.map((q, i) => (i && i < r.p.length - 1 ? q.map((v) => Math.round(v * 10) / 10) : q)) });

export function cutMetro(metro, city) {
  const cells = new Map(), rest = { ...metro, roads: metro.roads.map(coarse) };
  const cell = (key) => { if (!cells.has(key)) cells.set(key, Object.fromEntries(LISTS.map((l) => [l, []]))); return cells.get(key); };
  for (const name of LISTS) {
    delete rest[name];
    for (const row of metro[name] || []) cell(lotKey(row[0], row[1]))[name].push(row);
  }
  for (const name of RINGS) {
    delete rest[name];
    for (const ring of metro[name] || []) {
      const [xs, zs] = [0, 1].map((k) => ring.p.map((q) => Math.floor(q[k] / LOTS)));
      for (let i = Math.min(...xs); i <= Math.max(...xs); i++) for (let j = Math.min(...zs); j <= Math.max(...zs); j++) (cell(`${i}_${j}`)[name] ||= []).push(ring);
    }
  }
  // (the downtown map's starts: the area is chosen before that map has come)
  const files = new Map([['roads.json', JSON.stringify({ ...packMap(rest), lots: [...cells.keys()], places: city.starts })]]);
  for (const [key, cell] of cells) files.set(`${key}.json`, JSON.stringify(packMap(cell, { min: 8 })));
  files.set('city.json', JSON.stringify({ ...Object.fromEntries(Object.entries(city).filter(([k]) => !UNREAD.includes(k))), roads: city.roads.map(coarse) }));
  return files;
}
