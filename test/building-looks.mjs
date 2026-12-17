// The building looks (samples/shared/building-looks.js, ?buildings=<name>): shader patches found by their text in the
// engine's facade materials, the building kit's, New York's facade patches and a plugin's own set (Miami's). A patch
// point that moves in an engine change would leave a look half drawn without a word; here every one must be found, in
// every look, and 'current' must put each set's own numbers back.
// Run: node test/building-looks.mjs
import * as THREE from 'three';
import { createFacadeMaterials, BuildingKit } from '../src/world/index.js';
import { applyBuildingLook, lookStyle } from '../samples/shared/building-looks.js';
import { dressWalls } from '../samples/nyc-night/walls.js';
import { gradeFacades } from '../samples/nyc-night/facades.js';

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

function makeWorld(massing, loaded = 9) {
  const pbr = { albedo: null, normal: null, sizes: Array.from({ length: 16 }, (_, i) => 1 + i * 0.1), loaded };
  const set = createFacadeMaterials({ albedo: null, data: null }, pbr, { massing, relief: true, micro: { uniforms: {} } });
  const kit = new BuildingKit({ kit: { pieces: {}, names: [], sheet: { map: null, normalMap: null, arm: null } }, uniforms: set.uniforms });
  const col = () => ({ value: new THREE.Color() });
  return { mat: { facadeSet: set, facade: set.facade, facadeWin: set.windows }, tex: { facade: { albedo: null, data: null }, pbr }, plugins: [], buildingKit: kit,
    atmo: { darkness: 0, sky: { material: { uniforms: { uTwZen: col(), uTwHor: col(), uTwGlow: col() } } } } };
}
const compile = (m) => {
  const lib = THREE.ShaderLib[m.isMeshPhysicalMaterial ? 'physical' : 'standard'], sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(sh, null);
  return sh;
};

const worlds = {
  'the engine\'s materials (Atlanta)': () => makeWorld(true),
  'no photo sets (Chicago)': () => makeWorld(true, 0),
  'the phone tier': () => makeWorld(false),
  'facade patches on top (New York)': () => { const w = makeWorld(false); dressWalls({ world: w }); gradeFacades({ world: w, west: { x: -1, z: 0 } }); return w; },
  'a set of its own (Miami)': () => { const w = makeWorld(true); w.plugins.push({ name: 'miamiBuildings', mats: createFacadeMaterials(w.tex.facade, w.tex.pbr), kit: w.buildingKit }); return w; },
};
for (const [city, make] of Object.entries(worlds)) {
  const w = make(), sets = [w.mat.facadeSet, ...w.plugins.map((p) => p.mats)], sizes = JSON.stringify(sets.map((s) => s.uniforms.uPbrSize.value));
  const mats = sets.flatMap((s) => [s.facade, s.windows, s.relief]).concat(w.buildingKit.material).filter(Boolean);
  const before = mats.map((m) => m.customProgramCacheKey()), text = (m) => { const c = compile(m); return c.vertexShader + c.fragmentShader; }, own = mats.map(text);
  const look = applyBuildingLook({ world: w }, 'clean');
  for (const n of look.names) { look.set(n); for (const m of mats) compile(m); }
  look.set('clean');
  check(`${city}: every patch point found in ${mats.length} materials`, look.missing.size === 0, [...look.missing].join(', '));
  check(`${city}: programs of their own`, mats.every((m, i) => m.customProgramCacheKey() !== before[i]));
  const u = compile(mats[0]).uniforms.uLk;
  const bad = look.names.filter((n) => { look.set(n); return !u.value.every((v) => Number.isInteger(v.x)) || !sets.every((s) => s.uniforms.uPbrSize.value.every((v) => typeof v === 'number' && v > 0)); });
  check(`${city}: every look has a set and a size for each wall`, !bad.length, bad.join(', '));
  look.set('current');
  check(`${city}: 'current' puts the sets' sizes back`, JSON.stringify(sets.map((s) => s.uniforms.uPbrSize.value)) === sizes);
  // (the uniforms stay bound: three.js keeps one list for all programs of a material, so a look set again would find no table)
  check(`${city}: 'current' is the city's own shader`, mats.every((m, i) => text(m) === own[i] && 'uLkSnap' in compile(m).uniforms));
  look.set('stylized');
  const f = compile(mats[0]).fragmentShader; // a colour snapped after the grain would turn it into specks of other palette colours
  check(`${city}: the wall's palette colour comes before the micro grain`, f.indexOf('lkNear(fCol, 0)') > 0 && f.indexOf('lkNear(fCol, 0)') < f.indexOf('microAt(fPi'));
  const { data, width } = compile(mats[0]).uniforms.uLkSnap.value.image, z = 18, o = (((z >> 3) * 64 + 21) * width + (z & 7) * 64 + 21) * 4;
  check(`${city}: the palette table keeps a grey wall grey`, Math.max(...data.slice(o, o + 3)) - Math.min(...data.slice(o, o + 3)) < 20, data.slice(o, o + 3).join(' '));
}
// The NYC dusk pattern must cover punched windows, both offices on a filtered
// edge and the two wall averages. A missing patch used to fall back silently.
{
  const world = makeWorld(false), { facade, windows, relief } = world.mat.facadeSet;
  const mats = [facade, windows, relief];
  const enabled = f => f.includes('#define FACADE_CUSTOM_OCCUPANCY');
  check('standard facades keep gradual dusk lighting', mats.every(m => {
    const f = compile(m).fragmentShader;
    return !enabled(f) && f.includes('smoothstep(-0.009, 0.009, score - threshold)');
  }));
  gradeFacades({ world, west: { x: -1, z: 0 } });
  for (const [i, m] of mats.entries()) {
    const f = compile(m).fragmentShader;
    check(`NYC ${['facade', 'windows', 'relief'][i]}: custom occupancy reaches both rooms and their averages`,
      enabled(f) && f.includes('return max(rowLit, single);') &&
      f.includes('fOccupancy(uv, id, store,') && f.includes('fOccupancy(cell, id,') &&
      f.includes('fOccupancy(cell + stepCell, nearId,') && (f.match(/litM = fMeanOccupancy\(/g) || []).length === 2);
  }
}
// the far city's boxes take the palette of a look that has one, and nothing without
{
  const t = lookStyle('stylized').farTint, c = t([0.3, 0.12, 0.08], {});
  check('far boxes: a brick box takes a palette colour', c.length === 3 && c.every((v) => v > 0 && v <= 1) && c[0] > c[2], c.map((v) => v.toFixed(2)).join(' '));
  check('far boxes: an unknown look changes nothing', Object.keys(lookStyle('nope')).length === 0);
}
console.log(failures ? `${failures} failure(s)` : 'All building-look checks passed.');
process.exit(failures ? 1 : 0);
