// Headless checks for the park kit (src/world/ParkKit.js, samples/public/park/kit.glb): the file has every piece its contract
// names inside its triangle budget, with sane sizes and lit colours; build() merges a list into one mesh per material and
// throws on a wrong name; fence() puts posts along the line with two rails between neighbours, and leaves a gate out; the
// scenery takes the kit (parkCorner's lamp, bench and fence; countryRoad's fences) with the colliders it has without it, and
// says where grass grows; groundCover takes a gravel photograph and a lawn. No browser (the GLB is read without its pictures).
// Run: node test/park-kit.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ParkKit } from '../src/world/ParkKit.js';
import { parkCorner, countryRoad, groundCover } from '../src/world/Scenery.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? '  ' + detail : ''}`);
}
const near = (a, b, e) => Math.abs(a - b) <= e;

/** The GLB without its pictures: three's loader wants a browser to decode them. */
function readGlb(file) {
  const b = fs.readFileSync(file), jsonLen = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jsonLen).toString()), bin = b.subarray(20 + jsonLen);
  delete json.images; delete json.textures; delete json.samplers;
  json.extensionsUsed = (json.extensionsUsed || []).filter((x) => !/texture/i.test(x)); json.extensionsRequired = (json.extensionsRequired || []).filter((x) => !/texture/i.test(x));
  for (const m of json.materials) { delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; } }
  let s = Buffer.from(JSON.stringify(json)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + s.length + bin.length, 8); head.writeUInt32LE(s.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const all = Buffer.concat([head, s, bin]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}
const FILE = new URL('../samples/public/park/kit.glb', import.meta.url);
const kit = new ParkKit((await readGlb(FILE)).scene);
const tris = (parts) => parts.reduce((n, p) => n + p.geometry.index.count / 3, 0);
const boxOf = (o) => new THREE.Box3().setFromObject(o);

// ---- the file: [near budget, mid budget, height from, to] (tools/blender/park/README.md)
{
  const WANT = { lantern: [9000, 1800, 3.3, 3.7], bench: [9000, 1800, 0.8, 1], litterBin: [6000, 1200, 0.8, 1.1], fencePost: [1500, 200, 1.1, 1.35], fenceRailA: [900, 160, 0.08, 0.2], fenceRailB: [900, 160, 0.08, 0.2],
    boulderA: [2500, 500, 0.3, 0.8], boulderB: [2500, 500, 0.3, 0.8], boulderC: [2500, 500, 0.3, 0.8], edgeA: [260, 260, 0.05, 0.2], edgeB: [260, 260, 0.05, 0.2], edgeC: [260, 260, 0.05, 0.2],
    pebbles: [1500, 1500, 0, 0.05], signpost: [2500, 2500, 2, 2.5], mushrooms: [1400, 1400, 0.04, 0.15], leaves: [700, 700, 0, 0.06] };
  const bad = Object.entries(WANT).filter(([id, [n, m, lo, hi]]) => { const P = kit.pieces[id]; if (!P || tris(P.near) > n || tris(P.mid) > m) return true; const b = boxOf(kit.build([[id, 0, 0]])), h = b.max.y - b.min.y; return h < lo || h > hi; });
  check('kit: every piece, in its budget, at its size', bad.length === 0, bad.map(([id]) => id).join(' ') || `${Object.keys(kit.pieces).length} pieces`);
  check('kit: file under 900 KB', fs.statSync(FILE).size < 900e3, `${Math.round(fs.statSync(FILE).size / 1e3)} KB`);
  check('kit: the bulb glows, the glass lets it through', kit.lit?.isMeshStandardMaterial && kit.lit.emissive.r > 0.5 && kit.materials.Glass.transparent && !kit.materials.Glass.depthWrite);
}

// ---- build
{
  const list = [['bench', 2, -4, Math.PI / 2], ['lantern', 3, -6], ['boulderA', -2, -7, 0, 1.5, -0.1]], g = kit.build(list), light = kit.build(list, { fine: false });
  const mats = new Set(list.flatMap(([id]) => kit.pieces[id].near.map((p) => p.material)));
  check('build: one mesh per material', g.children.length === mats.size && new Set(g.children.map((m) => m.material)).size === mats.size, `${g.children.length}`);
  const count = (o) => o.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
  check('build: all triangles; fine false: a fraction of them', count(g) === list.reduce((n, [id]) => n + tris(kit.pieces[id].near), 0) && count(light) < count(g) * 0.3, `${count(g)} / ${count(light)}`);
  const b = boxOf(kit.build([['bench', 2, -4, Math.PI / 2]])), a = boxOf(kit.build([['bench', 0, 0]])), size = (x) => x.getSize(new THREE.Vector3());
  check('build: yaw turns, x and z place', near(size(b).z, size(a).x, 1e-3) && near(size(b).x, size(a).z, 1e-3) && b.containsPoint(new THREE.Vector3(2, 0.4, -4)));
  check('build: light and glass cast no shadow, the rest does', g.children.every((m) => m.castShadow === !/Glass|Bulb/.test(m.material.name)));
  let msg = ''; try { kit.build([['benhc', 0, 0]]); } catch (e) { msg = e.message; }
  check('build: a wrong name throws and lists the pieces', /benhc/.test(msg) && /bench/.test(msg));
}

// ---- fence
{
  const line = [[0, 0], [0, -24], [12, -24]], f = kit.fence(line, { seed: 4 }), posts = f.filter((p) => p[0] === 'fencePost'), rails = f.filter((p) => /^fenceRail/.test(p[0]));
  check('fence: a post about every 2.4 m, two rails between neighbours', posts.length === 16 && rails.length === 30, `${posts.length} posts, ${rails.length} rails`);
  const b = boxOf(kit.build(f));
  check('fence: stays on its line', b.min.x > -0.25 && b.max.x < 12.25 && b.max.z < 0.25 && b.min.z > -24.25 && b.max.y < 1.35);
  const gate = kit.fence(line, { seed: 4, skip: (x, z) => z > -13 && z < -9 }), gp = gate.filter((p) => p[0] === 'fencePost');
  check('fence: skip leaves a gate', gp.length < posts.length && !gp.some((p) => p[1 + 1] > -13 && p[2] < -9) && gate.filter((p) => /^fenceRail/.test(p[0])).length <= rails.length - 2 * (posts.length - gp.length) - 2);
  check('fence: the same seed gives the same fence', JSON.stringify(kit.fence(line, { seed: 4 })) === JSON.stringify(f) && JSON.stringify(kit.fence(line, { seed: 5 })) !== JSON.stringify(f));
}

// ---- the scenery with a kit
{
  const boxes = (make) => { const physics = new PhysicsWorld(), r = make(physics); return [r, physics.staticBoxes.length]; };
  const [plain, n0] = boxes((physics) => parkCorner({ physics })), [r, n1] = boxes((physics) => parkCorner({ physics, kit, lamp: [3, -6] }));
  const names = []; r.group.traverse((o) => { if (o.isMesh) names.push(o.material.name); });
  check('park: made of the kit (timber, iron, glass, stone)', ['Park Timber', 'Park Iron', 'Park Glass', 'Park Stone'].every((n) => names.includes(n)));
  check('park: at least the colliders of the plain one', n1 >= n0, `${n0} -> ${n1}`);
  check('park: the lamp says where its bulb is', !!r.lamp && near(r.lamp.position.x, 3, 1e-6) && near(r.lamp.position.z, -6, 1e-6) && near(r.lamp.position.y, 3.2, 0.2) && r.lamp.bulb === kit.lit && !plain.lamp);
  const [px, pz] = r.paths[0].points[1];
  check('park: grass on the lawn, none on the path', r.grassAt(px, pz) === 0 && r.grassAt(px - 8, pz) > 0);
  const [road, m1] = boxes((physics) => countryRoad({ physics, kit })), [road0, m0] = boxes((physics) => countryRoad({ physics }));
  const cam = new THREE.Vector3(0, 1.6, 0), shown = () => { let n = 0; road.group.traverseVisible((o) => { if (o.isMesh && o.material.name === 'Park Timber') n++; }); return n; };
  road.update(0, cam, 0); const here = shown(); road.update(0, new THREE.Vector3(0, 1.6, 3000), 0);
  check('road: split timber near the camera only', here > 0 && shown() === 0, `${here} pieces near, ${shown()} from 3 km`);
  check('road: colliders and trees as without the kit', m1 >= m0 && road.counts.trees === road0.counts.trees, `${m0} -> ${m1}`);
  check('road: no grass on the asphalt, some in the field', road.grassAt(0, -50) === 0 && road.grassAt(40, -50) > 0);
}

// ---- groundCover: gravel and lawn
{
  const paths = [{ points: [[0, 0], [0, -10]], width: 2 }], map = new THREE.Texture(), normalMap = new THREE.Texture();
  const plain = groundCover({ paths }), g = groundCover({ paths, gravel: { map, normalMap, size: 1.6 }, lawn: [1, 0.9, 0.8] });
  check('cover: gravel and lawn are another program than plain cover', g.key !== plain.key && plain.key === 'cover');
  check('cover: the photograph is bound', Object.values(g.uniforms).some((u) => u.value === map) && Object.values(g.uniforms).some((u) => u.value === normalMap));
}

console.log(failures ? `\n${failures} park kit check(s) failed` : '\nall park kit checks passed');
process.exit(failures ? 1 : 0);
