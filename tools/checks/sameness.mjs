// How alike the buildings of a region look, with and without the city's building designs (src/world/BuildingDesign.js).
// Each building is built by the engine's own BuildingBuilder (style.massing on, as the desktop tier) from the map with
// the city's style rules and the same per-building seeds as MapWorld, once without and once with the design file, and
// its look is (window type, wall set, colour family) of its largest part; the colour family is the wall's albedo (the
// glass's tint for a curtain wall) in 30 degree hue steps and three lightness steps, or grey under 0.12 saturation.
//   alike   street-facing neighbour pairs (two buildings with walls within 3 m of each other, both within 20 m of a named
//           street's centre line) that share window type, wall set and colour family, of all such pairs; and each part
//   looks   distinct looks among the region's buildings
//   right   of the buildings with a design, those whose look drawn by chance already had the design's window type, wall
//           set, colour family (how far chance was from the real building)
//   node tools/checks/sameness.mjs <city> --area=<name> [--style=<module>:<export>] [--designs=<file>]
// Atlanta: --area=peachtree-fairlie-poplar --style=samples/atlanta-drive/dress.js:ATL_STYLE (see docs/CHECKS.md).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { BuildingBuilder } from '../../src/world/Buildings.js';
import { PBR } from '../../src/world/FacadeTextures.js';
import { hashStr, mulberry32 } from '../../src/world/geom.js';
import { cityDesigns, footprints, listBuildings, region, ringDist } from '../building-designs.mjs';
import { isMain } from '../cli.mjs';
import { parseArgs, repoRoot } from './lib.mjs';

// the albedo a tint gives (linear): tintable sets are normalised to 0.58, the red and brown brick keep their own colour
const OWN = { [PBR.BRICK_RED]: [0.26, 0.075, 0.048], [PBR.BRICK_DARK]: [0.11, 0.05, 0.033] };
function family(s) {
  const k = s.col.map((v) => v / 255), base = s.cat === 'glass' ? [1, 1, 1] : OWN[s.pbr] || [0.58, 0.58, 0.58];
  const c = new THREE.Color(k[0] * base[0], k[1] * base[1], k[2] * base[2]), hsl = c.getHSL({}, THREE.SRGBColorSpace);
  const L = hsl.l < 0.35 ? 'dark' : hsl.l < 0.65 ? 'mid' : 'light';
  return hsl.s < 0.12 ? `grey-${L}` : `h${Math.floor(hsl.h * 12) * 30}-${L}`;
}

/** The looks of the region's buildings and its street-facing neighbour pairs, with or without the designs. */
export function sameness(map, designs, inside, style = {}, withDesigns = true) {
  const bld = new BuildingBuilder(map.bounds, { style: { ...style, massing: true, designs: withDesigns ? designs : null } });
  const fps = footprints(map).filter((f) => inside(f.c[0], f.c[1])), look = new Map();
  for (const f of fps) {
    const n0 = bld.samples.length;
    bld.add(f.b, mulberry32(((hashStr(String(f.b.n || '')) * 1e9) ^ (f.i * 2654435761)) >>> 0)); // MapWorld's seed
    const s = bld.samples[n0];
    if (s) look.set(f, { win: s.win, pbr: s.cat === 'glass' ? 'glass' : s.pbr, fam: family(s), design: s.design });
  }
  // the buildings as listBuildings groups them (a named building's parts are one), each by its largest part's look
  const at = (e) => fps.find((f) => f.n === (e.n || '') && Math.round(f.c[0]) === e.at[0] && Math.round(f.c[1]) === e.at[1]);
  const list = listBuildings(map, designs, inside).map((e) => ({ e, look: look.get(at(e)) })).filter((x) => x.look);
  const pairs = [], key = (l) => `${l.win}/${l.pbr}/${l.fam}`;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.e.fronts.length && b.e.fronts.length && !(a.e.n && same(a.e.n) === same(b.e.n || ''))) { // (one tower under two spellings is one)
      const nb = (a.e.n && b.e.next.includes(a.e.n)) || (b.e.n && a.e.next.includes(b.e.n)) || near(a.e, b.e, fps);
      if (nb) pairs.push([a.look, b.look]);
    }
  }
  const share = (f) => pairs.filter(([a, b]) => f(a, b)).length;
  return {
    buildings: list.length, designed: list.filter((x) => x.look.design).length, pairs: pairs.length, looks: new Set(list.map((x) => key(x.look))).size,
    alike: share((a, b) => key(a) === key(b)), win: share((a, b) => a.win === b.win), wall: share((a, b) => a.pbr === b.pbr), colour: share((a, b) => a.fam === b.fam),
    byBuilding: new Map(list.map((x) => [x.e.n || `${x.e.at}`, x.look])),
  };
}
const same = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
// two buildings' walls within 3 m (listBuildings' next names only named neighbours)
function near(a, b, fps) {
  const parts = (e) => fps.filter((f) => (e.n ? f.n === e.n : Math.round(f.c[0]) === e.at[0] && Math.round(f.c[1]) === e.at[1]));
  return parts(a).some((p) => parts(b).some((q) => ringDist(p.outer, q.outer) < 3));
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), city = a._[0];
  if (!city) { console.log('usage: node tools/checks/sameness.mjs <city> --area=<name> [--style=<module>:<export>] [--designs=<file>]'); process.exit(1); }
  const { map, designs } = cityDesigns(city, typeof a.designs === 'string' ? a.designs : undefined);
  const [mod, name] = typeof a.style === 'string' ? a.style.split(':') : [];
  const style = mod ? (await import(pathToFileURL(path.resolve(repoRoot, mod)).href))[name] : {};
  const inside = region(a, designs), pct = (n, d) => `${n} / ${d} (${d ? Math.round((100 * n) / d) : 0} %)`;
  const r0 = sameness(map, designs, inside, style, false), r1 = sameness(map, designs, inside, style, true);
  console.log(`${city} ${a.area || 'region'}: ${r1.buildings} buildings, ${r1.designed} with a design, ${r1.pairs} street-facing neighbour pairs`);
  console.log(`${''.padEnd(34)}${'drawn by chance'.padEnd(22)}designed`);
  for (const [k, label] of [['alike', 'alike (window, wall, colour)'], ['win', 'same window type'], ['wall', 'same wall set'], ['colour', 'same colour family']]) console.log(`${label.padEnd(34)}${pct(r0[k], r0.pairs).padEnd(22)}${pct(r1[k], r1.pairs)}`);
  console.log(`${'distinct looks'.padEnd(34)}${String(r0.looks).padEnd(22)}${r1.looks}`);
  // how far chance was from the real building: the designed buildings whose drawn look already had their design's part
  const D = [...r1.byBuilding].filter(([, l]) => l.design).map(([k, l]) => [r0.byBuilding.get(k), l]);
  const got = (f) => pct(D.filter(([a, b]) => f(a, b)).length, D.length);
  console.log(`chance already right, of the designed: window ${got((a, b) => a.win === b.win)}, wall ${got((a, b) => a.pbr === b.pbr)}, colour ${got((a, b) => a.fam === b.fam)}, all three ${got((a, b) => a.win === b.win && a.pbr === b.pbr && a.fam === b.fam)}`);
}
