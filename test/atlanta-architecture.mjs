// Exercise both building passes on real Atlanta lots. Do not rely on the
// renderer to report a missing model. Bad buildings are skipped during play.
import './helpers/dom-shim.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { ShaderLib } from 'three';
import { TileBuildingBuilder, BuildingBuilder, createFacadeMaterials } from '../src/world/Buildings.js';
import { RoadNetwork, RBIT } from '../src/world/RoadNetwork.js';
import { addCorridors } from '../samples/atlanta-drive/metro/index.js';
import { wayfinding } from '../samples/atlanta-drive/metro/places.js';
import { prepareArchitecture } from '../samples/atlanta-drive/metro/architecture/sites.js';
import plans from '../samples/shared/architecture/plans.json' with { type: 'json' };
import { college } from '../samples/shared/architecture/campus.js';
import { residence } from '../samples/shared/architecture/residences.js';
import { compactPlots } from '../samples/atlanta-drive/metro/architecture/plots.js';
import { residenceFinishes } from '../samples/shared/architecture/finishes.js';

const HOUSES = plans.houses.map(a => a.name),
  HALLS = plans.halls.map(a => a.name);
const file = name => readFileSync(new URL('../samples/public/atlanta/map/' + name, import.meta.url));
const delta = JSON.parse(gunzipSync(file('metro.json.gz')));
const city = JSON.parse(file('city.json'));
const first = city.buildings.length;
addCorridors(city, delta, wayfinding(delta, true));
const homes = city.buildings.filter(b => b.atl && !b.atl.campus);
const halls = city.buildings.filter(b => b.atl?.campus);
const east = homes.filter(({ atl: m }) => Math.hypot(m.x - 4451, m.z + 1534) < 600);
assert.ok(homes.length > 9000 && east.length > 205);
assert.ok(halls.length >= 35);
assert.equal(new Set(halls.filter(b => b.college).map(b => b.atl.form)).size, 3);
for (const b of city.buildings.slice(first)) if (b.t === 'house') assert.ok(b.atl && b.garden);
for (const { atl: m } of [...homes, ...halls]) {
  assert.ok(Math.abs(Math.hypot(m.nx, m.nz) - 1) < 1e-6);
  assert.ok(Number.isFinite(m.setback) && m.setback >= 0 && Number.isFinite(m.skew));
  assert.ok(m.w > 3 && m.d > 3 && m.form >= 0 && m.form < (m.campus ? HALLS : HOUSES).length);
}

// The longer elevation faces the same street whichever way the outline winds.
const rect = [
  [-5, -9],
  [5, -9],
  [5, 9],
  [-5, 9],
];
for (const [x, z] of [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
]) {
  const outline = { t: 'house', h: 6, p: rect };
  const reverse = { ...outline, p: rect.slice().reverse() };
  const road = {
    c: 'residential',
    l: 2,
    p: [
      [26 * x + 22 * z, 26 * z - 22 * x],
      [26 * x - 22 * z, 26 * z + 22 * x],
    ],
  };
  prepareArchitecture({ roads: [road], buildings: [outline, reverse] });
  for (const b of [outline, reverse]) {
    assert.ok(Math.abs(b.atl.nx - x) < 1e-6 && Math.abs(b.atl.nz - z) < 1e-6);
    assert.equal(b.atl.w, x ? 18 : 10);
    assert.ok(b.atl.setback > 5);
  }
  assert.equal(outline.atl.form, reverse.atl.form);
}
const excluded = [
  { p: rect, hl: [rect] },
  { p: rect, mh: 4 },
  {
    p: [
      [-6, 0],
      [5, 0],
      [-6, 13],
    ],
  },
  { p: rect, h: 24 },
];
assert.equal(prepareArchitecture({ roads: [], buildings: excluded.map(b => ({ t: 'house', ...b })) }).length, 0);
const frontage = bits =>
  RoadNetwork.prototype.frontage.call(
    {
      raster: { get: x => (x > 11.4 ? bits : 0) },
    },
    0,
    0,
    1,
    0,
    8
  );
assert.ok(frontage(RBIT.BUILDING) > 11);
assert.equal(frontage(RBIT.BUILDING | RBIT.SETBACK), 8);

// World and map coordinates differ. A streamed model inherits the original
// collider, has the same ground height and keeps all trim in the near pass.
const region = { minX: -100, minZ: -100, maxX: 100, maxZ: 100 };
const fixture = [
  ...HOUSES.map((_, i) => homes.find(b => b.atl.form === i && b.atl.w >= 9 && b.atl.d >= 8 && b.atl.setback > 8)),
  ...HALLS.map((_, i) => halls.find(b => b.college && b.atl.form === i)),
];
function verify(buf, name) {
  assert.ok(buf.tris > 70, name);
  const p = buf.pos.subarray(0, buf.n * 3),
    idx = buf.idx.subarray(0, buf.ni);
  assert.ok(p.every(Number.isFinite) && buf.fuv.subarray(0, buf.n * 2).every(Number.isFinite), name);
  assert.ok(
    idx.every(i => i < buf.n),
    name
  );
  for (let i = 0; i < p.length; i += 3) {
    assert.ok(Math.abs(p[i]) < 80 && Math.abs(p[i + 2]) < 80, 'wrong map origin');
    assert.ok(p[i + 1] > 6.5 && p[i + 1] < 40, 'model left behind when the tile rose');
    assert.ok(Math.abs(Math.hypot(buf.nor[i], buf.nor[i + 1], buf.nor[i + 2]) - 127) < 2, 'non-unit normal');
  }
}
for (const light of [false, true])
  for (const source of fixture) {
    const m = source.atl,
      name = (m.campus ? HALLS : HOUSES)[m.form];
    const offset = { x: m.x + 13, z: m.z - 19 };
    const b = { ...source, p: source.p.map(([x, z]) => [x - offset.x, z - offset.z]) };
    const model = m.campus ? college : residence;
    const opts = { offset, groundAt: () => 7, style: { modelFor: () => out => model(out, light) } };
    const builds = [];
    for (const mode of ['full', 'low', 'near']) {
      const writer = new TileBuildingBuilder(region, opts, mode);
      assert.equal(
        writer.add(b, () => 0.5),
        true,
        name
      );
      assert.ok(writer.lastDetailed);
      assert.equal(writer.colliders.length, 1);
      assert.equal(writer.colliders[0][4], 7);
      const cell = Array.from(writer.tileCells.values())[0];
      assert.ok(cell.keep, 'no detail slot in the low tile');
      if (mode !== 'near') verify(writer.tileBase, name);
      if (mode !== 'low') verify(cell.near, name);
      builds.push([writer.tileBase, cell.near]);
    }
    for (const part of [0, 1]) {
      const full = builds[0][part],
        split = builds[1 + part][part];
      assert.equal(full.n, split.n, name);
      assert.equal(full.tris, split.tris, name);
      for (const [field, n] of [
        ['pos', 3],
        ['info', 4],
        ['tint', 3],
        ['fuv', 2],
        ['nor', 3],
      ]) {
        assert.deepEqual(
          full[field].subarray(0, full.n * n),
          split[field].subarray(0, split.n * n),
          name + ' ' + field
        );
      }
    }
    const one = new BuildingBuilder(region, opts);
    assert.ok(one.add(b, () => 0.5));
    assert.equal(one.count, 1);
  }
// A street tile that also contains relief uses a different material for the
// porch detail. Both materials need the same surface finish extension.
const mats = createFacadeMaterials({}, {}, { relief: true });
residenceFinishes(mats);
residenceFinishes(mats);
for (const mat of [mats.facade, mats.relief]) {
  const shader = { ...ShaderLib.physical, uniforms: {} };
  mat.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.split('float atlPattern').length, 2);
  // Drawing the muntins before the rooms would silently drop the window grid.
  const fragment = shader.fragmentShader;
  const room = fragment.indexOf('vec3 room = fRoom(');
  const bars = fragment.indexOf('fEmis *= 1.0 - bar;');
  const surface = fragment.indexOf('diffuseColor.rgb *= fCol;');
  assert.ok(room > 0 && room < bars && bars < surface);
  assert.equal(fragment.indexOf('fEmis *= 1.0 - bar;', bars + 1), -1);
}

const original = city.buildings.filter(b => b.metroPlot);
for (const offset of [
  { x: 266.4, z: 118.01 },
  { x: 4887.2, z: -2559.7 },
]) {
  const packed = original.slice();
  compactPlots({ offset, data: { buildings: packed } });
  for (let i = 0; i < packed.length; i++) {
    const a = original[i],
      b = packed[i],
      ring = b.p;
    assert.ok(a !== b && a.t === b.t && a.h === b.h && a.m === b.m);
    for (let j = 0; j < 4; j++) {
      assert.equal(ring[j][0], a.p[j][0] - offset.x);
      assert.equal(ring[j][1], a.p[j][1] - offset.z);
    }
    const design = b.atl;
    if (!a.atl) {
      assert.equal(design, undefined);
      continue;
    }
    for (const k of ['x', 'z', 'w', 'd', 'nx', 'nz', 'setback', 'skew'])
      assert.ok(Math.abs(a.atl[k] - design[k]) < 1e-7, k);
    for (const k of ['form', 'campus', 'sign', 'seed']) assert.equal(a.atl[k], design[k], k);
  }
}
console.log(
  'PASS Atlanta residential streets and campus',
  homes.length,
  'homes,',
  halls.length,
  'campus buildings,',
  fixture.length,
  'plans, 2 tiers,',
  original.length,
  'reconstructed lots'
);
