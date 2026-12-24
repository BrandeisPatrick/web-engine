// Atlanta's maps for Node (the tests and the tools beside this file), as the game reads them: metro.json.gz and the lots
// kept beside it (lots.json.gz) as one map.
//   import { readMap, readMetro } from '.../tools/maps.mjs';   readMetro() -> what addCorridors takes
//   node samples/atlanta-drive/tools/maps.mjs split <grown.json[.gz]>   writes the two files from grow.py's one
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packMap, unpackMap } from '@vibe/engine/world';
import { joinLots, splitLots } from '../metro/regions.js';

const MAPS = new URL('../../public/atlanta/map/', import.meta.url);
export function readMap(file) {
  const bytes = readFileSync(typeof file === 'string' && !file.includes('/') ? new URL(file, MAPS) : file);
  return unpackMap(JSON.parse(bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes));
}
export const readMetro = () => joinLots(readMap('metro.json.gz'), readMap('lots.json.gz'));

if (process.argv[2] === 'split') {
  const { metro, lots } = splitLots(readMap(process.argv[3]));
  for (const [name, part] of [['metro.json.gz', metro], ['lots.json.gz', lots]]) {
    const bytes = gzipSync(JSON.stringify(packMap(part)), { level: 9 });
    writeFileSync(new URL(name, MAPS), bytes);
    console.log(name, bytes.length, 'bytes');
  }
}
