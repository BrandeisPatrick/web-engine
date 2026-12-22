#!/usr/bin/env node
// Packs a map file's number tables and road points (src/world/MapPack.js), or puts them back to read or edit it.
// Checks that what it wrote unpacks to the same map before it replaces the file. Running it twice changes nothing.
//   node tools/pack-map.mjs samples/public/atlanta/map/metro.json.gz            pack in place
//   node tools/pack-map.mjs <file> --unpack=<out.json>                         the plain map, for reading or a Python tool
import fs from 'node:fs';
import zlib from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { packMap, unpackMap } from '../src/world/MapPack.js';

const [file, ...flags] = process.argv.slice(2), to = flags.find((f) => f.startsWith('--unpack='))?.slice(9);
if (!file) { console.error('usage: node tools/pack-map.mjs <map.json[.gz]> [--unpack=<out.json>]'); process.exit(2); }
const gz = /\.gz$/, read = (f) => { const b = fs.readFileSync(f); return JSON.parse(b[0] === 31 && b[1] === 139 ? zlib.gunzipSync(b) : b); };
const bytes = (map, f) => gz.test(f) ? zlib.gzipSync(JSON.stringify(map), { level: 9 }) : Buffer.from(JSON.stringify(map));
if (to) { fs.writeFileSync(to, bytes(unpackMap(read(file)), to)); console.log(`${to}: ${fs.statSync(to).size} bytes, unpacked`); process.exit(0); }
const plain = unpackMap(read(file)), out = bytes(packMap(plain), file), was = fs.statSync(file).size;
if (!isDeepStrictEqual(unpackMap(JSON.parse(gz.test(file) ? zlib.gunzipSync(out) : out)), plain)) { console.error(`${file}: the packed map does not come back the same; nothing written`); process.exit(1); }
fs.writeFileSync(file, out);
console.log(`${file}: ${was} -> ${out.length} bytes, unpacks to the same map`);
