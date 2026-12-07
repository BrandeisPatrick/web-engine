// The baked maps a map suite runs over: every city it names by default, or one with --city=<name>, read from
// --map=<city.json> when given (a larger or new area before it has a game page; tools/checks/map-check.mjs).
import fs from 'node:fs';
import path from 'node:path';

/** @param {string[]} all  @returns {{ city: string, map: any }[]} */
export function mapCities(all) {
  const a = Object.fromEntries(process.argv.slice(2).filter((s) => s.startsWith('--')).map((s) => s.slice(2).split('=')));
  return (a.city ? [a.city] : all).map((city) => ({
    city,
    map: JSON.parse(fs.readFileSync(a.city && a.map ? path.resolve(a.map) : new URL(`../../samples/public/${city}/map/city.json`, import.meta.url), 'utf8')),
  }));
}
