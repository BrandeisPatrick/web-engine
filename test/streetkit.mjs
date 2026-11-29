// The street kit and the textured furniture (world/StreetKit.js, world/Furniture.js, world/Props.js), headless on the
// procedural city: every furniture type carries the trim-atlas mapping within its triangle budget, the atlas tiles are
// not flat, the spacing rules (street trees <= step, pedestrian lamps between them) and the default Props build stay as
// they were, hideFurniture / hideDecals, and the kit's placement (deterministic, by city style), its engine-decal
// swap and its streaming window. Run: node --import ./test/helpers/dom-shim.mjs test/streetkit.mjs
import * as THREE from 'three';
import {
  MapWorld, buildStreetKit, STREETKIT_STYLES, FURNITURE_TYPES, makeFurnitureGeometry, makeLoosePropGeometry, LOOSE_PROP_TYPES,
  getFurnitureAtlas, FURN_TILES, FurnBuilder, FM,
} from '@vibe/engine/world';

let failures = 0;
const check = (name, ok, info = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`); };
for (const k of ['info', 'log']) { const f = console[k]; console[k] = k === 'log' ? f : () => {}; }

// ---------------------------------------------------------------------------------------------- furniture mapping
{
  const over = [], untiled = [];
  for (const t of FURNITURE_TYPES) {
    const g = makeFurnitureGeometry(t), u = g.getAttribute('aFurnUv');
    if (!u || u.itemSize !== 3 || u.count !== g.getAttribute('position').count) { untiled.push(`${t}: no aFurnUv`); continue; }
    let tiled = 0; for (let i = 0; i < u.count; i++) if (u.getZ(i) > 0) tiled++;
    if (tiled / u.count < 0.2) untiled.push(`${t} ${Math.round(100 * tiled / u.count)}%`);
    if (g.userData.tris > 1200) over.push(`${t} ${g.userData.tris}`);
  }
  check('furniture: every type carries aFurnUv, at least a fifth of it on an atlas tile', untiled.length === 0, untiled.join(', '));
  check('furniture: every type within 1,200 triangles', over.length === 0, over.join(', '));
  const B = new FurnBuilder();
  B.lathe([[0.1, 0], [0.1, 1]], 16, FM.galv);
  const g = B.build('furniture'), u = g.getAttribute('aFurnUv');
  let umin = Infinity, umax = -Infinity, vmax = -Infinity;
  for (let i = 0; i < u.count; i++) { umin = Math.min(umin, u.getX(i)); umax = Math.max(umax, u.getX(i)); vmax = Math.max(vmax, u.getY(i)); }
  const ts = FURN_TILES.galv[1];
  check('FurnBuilder: a lathe maps round (u spans the circumference, v the height)', Math.abs((umax - umin) / ts - 2 * Math.PI * 0.1) < 0.05 && Math.abs(vmax / ts - 1) < 1e-3, `u ${((umax - umin) / ts).toFixed(3)} m, v ${(vmax / ts).toFixed(3)} m`);
  check('furniture: the tile codes stay inside the atlas', [...FURNITURE_TYPES].every((t) => { const a = makeFurnitureGeometry(t).getAttribute('aFurnUv'); for (let i = 0; i < a.count; i++) if (a.getZ(i) > 16) return false; return true; }));
  for (const t of LOOSE_PROP_TYPES) {
    const lg = makeLoosePropGeometry(t); lg.computeBoundingBox();
    const c = lg.boundingBox.getCenter(new THREE.Vector3());
    check(`loose prop '${t}': real geometry, centred on its box`, lg.userData.tris >= 100 && c.length() < 0.02 && !!lg.getAttribute('color'), `${lg.userData.tris} tris, centre ${c.toArray().map((x) => x.toFixed(3)).join(' ')}`);
  }
  const A = getFurnitureAtlas(512), D = A.image.data, N = A.image.width, T = N / 4;
  const flat = [];
  for (let id = 0; id < 10; id++) {
    const cx = (id % 4) * T, cy = Math.floor(id / 4) * T; let lo = 255, hi = 0;
    for (let y = 0; y < T; y += 3) for (let x = 0; x < T; x += 3) { const v = D[((cy + y) * N + cx + x) * 4 + 3]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi - lo < 12) flat.push(id);
  }
  check('furniture atlas: 512 px, every used tile has relief', N === 512 && flat.length === 0, flat.length ? `flat tiles ${flat}` : '');
}

// ---------------------------------------------------------------------------------------------- props rules + kit
const every = () => true;
const build = async (props) => {
  const scene = new THREE.Scene();
  const world = new MapWorld({ scene, renderer: null, forceProcedural: true, traffic: false, streaming: false, physics: true, props });
  await world.load(() => {});
  return { world, scene };
};
const plain = await build(undefined);
const ruled = await build({ streets: { treeSpacing: { road: every, step: 9.1 }, pedLights: { road: every, style: 'lantern' } } });
{
  const P = plain.world.props, Q = ruled.world.props;
  check('props: no rule = no pedestrian lamps, lanterns or spacing records', !P.counts.pedLights && !(P.counts.lampStyles || {}).lantern && P._treeS.size === 0);
  let gaps = 0, over = 0;
  for (const rec of Q._treeS.values()) for (const side of [-1, 1]) { const s = rec[side]; for (let i = 1; i < s.length; i++) { gaps++; if (s[i] - s[i - 1] > 9.1 + 1e-6 && s[i] - s[i - 1] < 12) over++; } }
  check('props: treeSpacing plants rows with neighbours at most 9.1 m apart', gaps > 200 && over === 0, `${gaps} gaps, ${over} over the step`);
  check('props: more street trees with the rule', Q.counts.trees > P.counts.trees, `${P.counts.trees} -> ${Q.counts.trees}`);
  check('props: pedLights adds lanterns as lamps (lamp heads for the lights)', Q.counts.pedLights > 50 && Q.counts.lampStyles.lantern === Q.counts.pedLights && Q.lampHeads.length >= Q.counts.lamps, `${Q.counts.pedLights} lanterns`);
  const meters = P.F.count('meter');
  const hidden = P.hideFurniture(['meter'], (it, t) => t === 'meter' && it.x > 0);
  const F = P.furniture; let shown = 0, k = 0;
  P.updateCulling(1, new THREE.Vector3(0, 2, 0));
  for (const [type, list] of P.F.types) for (let i = 0; i < list.length; i++, k++) if (type === 'meter' && list[i].x > 0 && F.vis[k]) shown++;
  check('props: hideFurniture hides what the filter takes, culling never shows it again', hidden.length > 0 && hidden.length < meters && shown === 0, `${hidden.length} of ${meters} meters`);
}
{
  const { world, scene } = ruled;
  const decals0 = world.props.decals.filter((d) => d.a === 'manhole' || d.a === 'drain').length;
  const kit = await buildStreetKit({ world, scene, url: null, desk: true, style: 'atlanta', seed: 9 });
  const c = kit.counts;
  check('kit: procedural insets placed (covers, valves, grates, sidewalk plates, tree beds)', c.manholes > 100 && c.valves > 100 && c.grates > 50 && c.hatches > 20 && c.pits > 100, JSON.stringify({ m: c.manholes, v: c.valves, g: c.grates, h: c.hatches, p: c.pits }));
  check('kit: no url = no scanned props, the engine hydrants and bins stay', !kit.scanned && c.hydrants === 0 && c.cans === 0 && world.props.F.types.get('hydrant').every((h) => !h._hidden));
  const hidden = world.props.decals.filter((d) => d._hidden).length;
  check('kit: the engine manhole / drain decals are hidden (the kit draws them)', hidden === decals0 && decals0 > 0, `${hidden} / ${decals0}`);
  check('kit: one batch + one shadow mesh in the scene', scene.children.filter((o) => o.isBatchedMesh && o.name === 'street-kit').length === 1 && scene.children.filter((o) => o.isInstancedMesh && o.name === 'street-kit-contact-shadows').length === 1);
  kit.update(new THREE.Vector3(0, 2, 0), true);
  const live0 = c.liveInstances, cells0 = c.liveCells;
  check('kit: only the window around the camera is live', live0 > 0 && live0 < c.records && cells0 < c.cells, `${live0} of ${c.records} records, ${cells0} of ${c.cells} cells`);
  const Bd = world.bounds, far = new THREE.Vector3(Bd.minX + (Bd.maxX - Bd.minX) * 0.8, 2, Bd.minZ + (Bd.maxZ - Bd.minZ) * 0.25);
  kit.update(far, true);
  check('kit: the window follows the camera', c.liveCells > 0 && c.liveInstances !== live0, `${cells0} -> ${c.liveCells} cells`);
  kit.update(far.clone().add(new THREE.Vector3(20, 0, 0))); // a small move: no restream
  check('kit: contact shadows of the live cells', c.liveShadows > 0 && kit.shadows.count === c.liveShadows);
  kit.dispose();
  check('kit: dispose removes its meshes', !scene.children.some((o) => o.name && o.name.startsWith('street-kit')));
  // deterministic and styled
  const plain1 = await build(undefined), plain2 = await build(undefined);
  const a = await buildStreetKit({ world: plain1.world, scene: new THREE.Scene(), url: null, style: 'nyc', seed: 4 });
  const n0 = a.counts.records; a.dispose();
  const b = await buildStreetKit({ world: plain2.world, scene: new THREE.Scene(), url: null, style: 'nyc', seed: 4 });
  check('kit: the same world and seed place the same kit', b.counts.records === n0 && JSON.stringify(b.counts) === JSON.stringify({ ...a.counts }), `${n0} / ${b.counts.records}`);
  b.dispose();
  const m = await buildStreetKit({ world: plain2.world, scene: new THREE.Scene(), url: null, style: 'miami', seed: 4 });
  check('kit: styles are presets on generic', ['nyc', 'atlanta', 'miami'].every((k) => STREETKIT_STYLES[k] && STREETKIT_STYLES.generic.pits) && m.style.pits[0][0] === 'shell' && m.style.bedCurb === true);
  m.dispose();
}

// ---------------------------------------------------------------------------------------------- kerb ramps (street styles)
{
  const scene = new THREE.Scene();
  const world = new MapWorld({ scene, renderer: null, forceProcedural: true, traffic: false, streaming: false, physics: true, street: { preset: 'atlanta' },
    props: { streets: { treeSpacing: { road: every }, pedLights: { road: every, style: 'lantern' } } } });
  await world.load(() => {});
  const P = world.props;
  let onRamp = 0, items = 0;
  const SIGNAL = new Set(['mastPole', 'mastArm', 'sigHead', 'pedHead', 'pedPole']); // the corner's signal pole stands beside its ramps
  for (const [t, list] of P.F.types) for (const it of list) { if (SIGNAL.has(t)) continue; items++; if (P.onRamp(it.x, it.z, 0)) onRamp++; }
  check('ramps: street styles give kerb-ramp keep-outs; no furniture but the signal poles stands on one', P.counts.rampZones > 50 && items > 1000 && onRamp === 0, `${P.counts.rampZones} ramp zones, ${onRamp} of ${items} items on one`);
  const kit = await buildStreetKit({ world, scene, url: null, desk: true, style: 'atlanta', seed: 9 });
  const bad = Object.values(kit.spots).flat().filter(([x, z]) => P.onRamp(x, z, 0)).length;
  check('ramps: the kit keeps its cans, boxes, barriers and beds off them', bad === 0, `${bad} on a ramp`);
  kit.dispose();
}

console.log(failures ? `\n${failures} streetkit check(s) FAILED` : '\nstreetkit: all checks passed');
process.exit(failures ? 1 : 0);
