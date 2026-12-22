// The ground a headless check builds a city on: flat, or with --terrain=<terrain.bin.gz> the city's real heights
// (Terrain.js, drawn and read page by page as Atlanta Drive has it). Spread into MapWorld's options:
//   new MapWorld({ scene, renderer: null, ...hills({ map, farlandUrl: false }), ... })
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeTerrain } from '../../src/world/terrain-codec.js';

const file = (process.argv.find((a) => a.startsWith('--terrain=')) || '').slice(10);

export function hills(data) {
  if (!file) return { terrain: false, data };
  const bytes = fs.readFileSync(file);
  return { terrain: { paged: true }, data: { ...data, terrain: decodeTerrain(/\.gz$/.test(file) ? gunzipSync(bytes) : bytes) } };
}
export const onHills = !!file;
