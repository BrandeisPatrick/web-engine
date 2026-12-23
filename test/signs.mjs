// The brands' signs (src/world/Signs.js) on the facade kit and the cities' atlases (tools/sign-atlas.mjs), no browser:
// a shop band's face sits in the kit frame's opening, proud of the engine's face (standard rule 1.7), over the band's
// span with its letters running to the viewer's right; a blade gets a face on each side; a shop with a blade shows one
// brand on both; a chain shows up on some shops, not most, and no local brand twice in a detail cell; neon brands' bands
// are tubes; each city's atlas has a cell for every sign its brands and places need; a place's name goes on its tower;
// LED screens go on walls that face the road they are for.
// node test/signs.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { parseBuildingKit, KitPlan } from '../src/world/BuildingKit.js';
import { Signs, screenSpots, SIGN_MODES as M } from '../src/world/Signs.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const read = (f) => fs.readFileSync(new URL(`../samples/public/${f}`, import.meta.url));
const buf = read('buildings/building-kit.glb');
const kit = await parseBuildingKit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const index = JSON.parse(read('atlanta/signs/signs.json'));
const fakeKit = { kit, plans: new Map(), version: 0 };
const signs = new Signs({ index, texture: new THREE.Texture(), kit: fakeKit, range: 260 });

const F = kit.pieces['sign-fascia'].signFace, B = kit.pieces['blade-sign'].signFace;
check('the kit says where its sign band and blade faces are', F && B && Math.abs(F[2] - F[5]) < 1e-3 && B[3] - B[0] > 0.1, `band ${F && F.map((v) => +v.toFixed(3))}, blade ${B && B.map((v) => +v.toFixed(3))}`);

// a city's own boards: a shop of a modelled street hangs only where a board asks for it
{
  const at = { x: 0, y: 3, z: 0, nx: 0, nz: 1, w: 6, h: 0.6 };
  const [front, flag, tall, wall, dealt] = signs.add('own', [{ ...at, kind: 'front', wants: 'dogear-alley' }, { ...at, kind: 'flag', wants: 'brass-possum', w: 0.8, h: 0.9 }, { ...at, kind: 'tall', wants: 'moonvine', w: 1.5, h: 6 }, { ...at, kind: 'wall', wants: 'fizzwell' }, { ...at, kind: 'front' }]);
  const set = signs.sets.get('own'), street = new Set(JSON.parse(fs.readFileSync(new URL('../samples/atlanta-drive/names.json', import.meta.url))).brands.filter((b) => b.street).map((b) => b.id));
  check('a board that asks for a brand gets it: a band, a flag with two sides, a tube sign up a pylon, a painted wall that stays dark at night',
    front.brand === 'dogear-alley' && flag.brand === 'brass-possum' && tall.brand === 'moonvine' && wall.brand === 'fizzwell' && set.length === 6 && set[3].mode === M.NEON && set[4].gain === 0, set.map((f) => f.brand).join(', '));
  check("the modelled streets' shops are in the atlas and in no deck", street.size > 10 && [...street].every((id) => signs.brands.has(id)) && !Object.values(signs.deck).flat().some((b) => street.has(b.id)) && !street.has(dealt.brand), `${street.size} shops`);
  signs.remove('own');
}

// a wall facing +x (normal (1, 0)): a 6 m shop band at y 3.5, a blade over it, as Buildings.js storefront() puts them
const plan = new KitPlan(), I = kit.index, len = 6, ky = 0.46 / 0.75;
plan.put(I['sign-fascia'], 10, 3.5, 4, 1, 0, len - 3.2, 0, 1, ky, 0.5, 10, 4, 0, 0x804020, 0);
plan.put(I['blade-sign'], 10, 5.2, 4 - (len - 0.2), 1, 0, 0, 0, 1, 1, 0.5, 10, 4 - (len - 0.2), 0, 0x804020, 0);
fakeKit.plans.set('a', { plan }); fakeKit.version++;
const faces = signs._kitFaces(plan);
const band = faces[0], blades = faces.slice(1);
check('one face on the band and two on the blade', faces.length === 3, `${faces.length} faces`);
check("the band's face 1.6 cm in front of the engine's face, in the frame's opening",
  band && Math.abs(band.x - (10 + F[5] + 0.016)) < 1e-4 && Math.abs(band.w - (len - 0.12)) < 1e-3 && Math.abs(band.h - (F[4] - F[1]) * ky) < 1e-3 && Math.abs(band.y - (3.5 + (F[1] + F[4]) / 2 * ky)) < 1e-4,
  band && `x ${band.x.toFixed(3)} w ${band.w.toFixed(2)} h ${band.h.toFixed(3)}`);
check("its letters run to the viewer's right (facing the wall: -z here), its centre over the band's span",
  band && band.rx === 0 && band.rz === -1 && Math.abs(band.z - (4 - (len - 0.12) / 2 - 0.06)) < 1e-3, band && `right (${band.rx}, ${band.rz}), z ${band.z.toFixed(2)}`);
check("the blade's two faces back to back along the wall, each 1.6 cm off its panel",
  blades.length === 2 && Math.abs(Math.abs(blades[0].z - blades[1].z) - 2 * (B[3] + 0.016)) < 1e-3 && blades[0].rx === -blades[1].rx, blades.map((f) => `z ${f.z.toFixed(3)} right (${f.rx}, ${f.rz})`).join('; '));
check('a shop with a blade shows one brand on both (a brand with a projecting sign)', blades.length === 2 && band && blades.every((f) => f.brand === band.brand) && ['blade', 'disc'].includes(index.brands.find((b) => b.id === band.brand).sign), band && band.brand);

// the deal over many detail cells: 200 cells of 6 shops
const brands = new Map(index.brands.map((b) => [b.id, b]));
let shops = 0, chains = 0, plain = 0, twice = 0, neonOK = 0, neon = 0;
const per = new Map();
for (let c = 0; c < 200; c++) {
  const d = signs.dealer(c * 7919 + 1), seen = new Set();
  for (let k = 0; k < 6; k++) {
    const b = d.next(false); shops++;
    if (!b) { plain++; continue; }
    if (b.scope === 'national') chains++; else { if (seen.has(b.id)) twice++; seen.add(b.id); }
    per.set(b.id, (per.get(b.id) || 0) + 1);
    const s = signs.signOf(b, 'front');
    if (b.neon && !['blade', 'disc'].includes(b.sign)) { neon++; if (s && s.mode === M.NEON && s.cell === `neon:${b.id}`) neonOK++; }
  }
}
const top = Math.max(...per.values()) / shops;
check('a chain on about a quarter of the shops, a few bands plain', chains / shops > 0.15 && chains / shops < 0.35 && plain / shops < 0.12, `${(100 * chains / shops).toFixed(0)} % chains, ${(100 * plain / shops).toFixed(0)} % plain`);
check('no brand on more than 5 % of the shops, no local brand twice in a cell', top < 0.05 && twice === 0, `top ${(100 * top).toFixed(1)} %, ${twice} repeats`);
check("the neon brands' bands are tube signs", neon > 0 && neonOK === neon, `${neonOK} of ${neon}`);
check('only shop brands on the shop fronts (no fuel, airline or team)', [...per.keys()].every((id) => brands.get(id).shop && brands.get(id).kind !== 'hotel'));

// a city's own boards (New York's): a brand each, and with a neon share that many as tubes
const boards = Array.from({ length: 40 }, (_, i) => ({ x: i * 6, y: 4, z: 0, nx: 0, nz: 1, w: i % 5 ? 4 : 1, h: i % 5 ? 1 : 4, kind: i % 5 ? 'front' : 'blade', seed: i }));
const lit = signs.add('test', boards.map((b) => ({ ...b })), { neon: 0.6 }), drawn = signs.sets.get('test');
const fronts = drawn.filter((f) => f.h < f.w), tubes = fronts.filter((f) => f.mode === M.NEON).length / fronts.length;
const tall = drawn.filter((f) => f.h > f.w), words = tall.filter((f) => f.mode === M.NEON && f.rect === signs.cells[`neonv:${f.brand}`]).length;
check("a city's own boards: a brand on each, about the neon share of the fronts as tubes, a neon blade brand's word on a tall blade", lit.every((b) => b.brand && b.light) && tubes > 0.4 && tubes < 0.8 && words > 0 && tall.every((f) => f.mode !== M.NEON || f.rect === signs.cells[`neonv:${f.brand}`]), `${(100 * tubes).toFixed(0)} % of the fronts tubes, ${words} of ${tall.length} blade faces in tube letters`);
signs.remove('test');

// every city's atlas: a cell for every sign its brands need
for (const city of ['atlanta', 'nyc', 'chicago', 'miami']) {
  const ix = JSON.parse(read(`${city}/signs/signs.json`)), C = ix.cells, miss = [];
  for (const b of ix.brands) {
    if (!C[`brand:${b.id}`]) miss.push(`brand:${b.id}`);
    if (b.neon && !C[`neon:${b.id}`]) miss.push(`neon:${b.id}`);
    if (b.sign === 'blade' && !C[`flag:${b.id}`]) miss.push(`flag:${b.id}`);
    if (['blade', 'disc', 'pylon'].includes(b.sign) && !C[`front:${b.id}`]) miss.push(`front:${b.id}`);
  }
  for (const p of ix.places) if (!C[`crown:${p.id}`]) miss.push(`crown:${p.id}`);
  const shopN = ix.brands.filter((b) => b.shop).length, ads = ix.brands.filter((b) => b.ad).length;
  check(`${city}: the atlas has every brand's and place's signs, shop brands and LED ads to deal`, !miss.length && shopN >= 20 && ads >= 6, `${Object.keys(C).length} cells, ${shopN} shop brands, ${ads} ads${miss.length ? `; missing ${miss.slice(0, 4).join(' ')}` : ''}`);
}

// a place's name on its tower, the screens on the walls that face their road
const tower = { p: [[0, 0], [30, 0], [30, 20], [0, 20]], h: 120, n: 'Test Tower' };
const world = { data: { buildings: [tower], roads: [{ n: 'Main Avenue', p: [[-50, 30], [80, 30]] }, { n: 'Side Street', p: [[15, -50], [15, 80]] }] }, offset: { x: 0, z: 0 }, getGroundHeight: () => 0 };
const s2 = new Signs({ index: { ...index, places: [{ id: index.places[0].id, records: { name: 'Test Tower', at: [15, 10], r: 20 } }] }, texture: new THREE.Texture() });
const n = s2.crowns(world), cr = s2.sets.get('crowns') || [];
check("a place's name on its tower: its two widest walls, facing apart, near the top", n === 2 && cr.every((f) => f.y > 100 && f.y < 120 && f.mode === M.CROWN) && cr[0].rx * cr[1].rx + cr[0].rz * cr[1].rz < -0.9, cr.map((f) => `y ${f.y.toFixed(1)} right (${f.rx.toFixed(2)}, ${f.rz.toFixed(2)})`).join('; '));
// the tower's facade: 3 m bays, 3.5 m floors (MapWorld.facadeGrid)
world.facadeGrid = () => ({ fp: { outer: tower.p, base: 0, h: 120 }, bayW: 3, fh: 3.5, windows: true });
const spots = screenSpots(world, { road: /^Main Avenue$/, at: { x: 15, z: 25 }, count: 2 }), sp = spots[0] || {};
const on = (v, k) => Math.abs(v / k - Math.round(v / k)) < 1e-6;
check('LED screens on the wall that faces their road: a bay in from its corner, sides on bay lines, top and bottom on floor lines over the street',
  spots.length === 1 && sp.nz === 1 && sp.nx === 0 && on(sp.x - sp.w / 2, 3) && on(sp.x + sp.w / 2, 3) && sp.x + sp.w / 2 <= 27 + 1e-6 && on(sp.y - sp.h / 2, 3.5) && on(sp.y + sp.h / 2, 3.5) && sp.y - sp.h / 2 >= 5 - 0.8 && sp.w >= 8 && sp.w <= 14,
  spots.map((p) => `(${p.x}, ${p.z}) facing (${p.nx}, ${p.nz}) ${p.w.toFixed(1)} x ${p.h.toFixed(1)} at ${(p.y - p.h / 2).toFixed(1)} m`).join('; '));
const lit2 = s2.screens(spots);
check('a screen: a dark cabinet on the wall, its face in a frame', s2.cabinets.count === 1 && Math.abs(lit2[0].w - (sp.w - 0.32)) < 1e-6 && lit2[0].mode === M.LED);
// a plain wall (a party wall the city's builder leaves bare): the screen keeps to its floor lines only
const bare = screenSpots(world, { road: /^Main Avenue$/, at: { x: 15, z: 25 }, count: 1, facade: (b) => ({ fp: { outer: b.p, base: 0, h: 120 }, bayW: 3, fh: 3.5, plain: () => true }) });
check('a plain wall: no bays to keep to, still between floor lines', bare.length === 1 && bare[0].plain && on(bare[0].y - bare[0].h / 2, 3.5));
// a wall in a slot of its own building (the builder's party wall: its other wing 4 m off): that wing hides it
const slot = { p: [[0, 0], [30, 0], [30, 20], [0, 20], [0, 12], [20, 12], [20, 8], [0, 8]], h: 30 };
const slotted = screenSpots({ ...world, data: { ...world.data, buildings: [slot] } }, { road: /^Main Avenue$/, at: { x: 15, z: 25 }, facade: (b) => ({ fp: { outer: b.p, base: 0, h: 30 }, plain: (party, k) => k === 6, any: false }) });
check('a wall its own building hides from the road: no screen', slotted.length === 0, slotted.map((q) => `(${q.x.toFixed(1)}, ${q.z.toFixed(1)})`).join(' '));
const corner = screenSpots(world, { road: /^Main Avenue$/, cross: /^Side Street$/, at: { x: 15, z: 25 } });
check('with a cross street: only at the corner', corner.length === 1 && screenSpots(world, { road: /^Main Avenue$/, cross: /^Nowhere$/, at: { x: 15, z: 25 } }).length === 0);
process.exit(failures ? 1 : 0);
