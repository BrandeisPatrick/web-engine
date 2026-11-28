// Street styles (world/StreetStyle.js, MapWorld `street`): presets resolve, the road material is unchanged with the
// option off and carries the street blocks with it on (lite: no anti-tiling, the cheap paths), the network builds the
// kerb profile, inlet throats and aSt on the sidewalk geometry, drops the junction boxes, packs the crosswalk codes
// (decoded here as the vertex shader does), places OSM crossings on junction arms and mid-block, and the bake's tag
// mapping gives the styles city.json stores. Run: node --import ./test/helpers/dom-shim.mjs test/street-style.mjs
import * as THREE from 'three';
import { MapWorld, resolveStreetStyle, STREET_PRESETS, createRoadMaterial, CROSSWALK, STREET_KIND } from '@vibe/engine/world';
import { crossingStyle } from '../tools/bake-map.mjs';

let failures = 0;
const ok = (c, name, extra = '') => { if (!c) failures++; console.error(`${c ? 'PASS' : 'FAIL'}  ${name}${!c && extra ? `  (${extra})` : ''}`); };
for (const k of ['info', 'log']) console[k] = () => {};

// ---------------------------------------------------------------- presets
const atl = resolveStreetStyle('atlanta');
ok(atl && atl.name === 'atlanta' && atl.road.gutter > 0 && atl.walk.band && atl.walk.band.kind === 'brick' && atl.crossing.style === 'ladder', 'atlanta preset: gutter pan, brick band, ladder crosswalks');
ok(resolveStreetStyle(false) === null && resolveStreetStyle(null) === null, 'false / null: off');
const o = resolveStreetStyle({ preset: 'miami', lite: true, road: { crack: 0.1 } });
ok(o.name === 'miami' && o.lite && o.road.crack === 0.1 && o.road.gutter === STREET_PRESETS.miami.road.gutter && o.walk.pattern === 'pavers', 'overrides merge over the preset');
ok(resolveStreetStyle('nowhere').name === 'default' && resolveStreetStyle('nyc').kerb.profile === 'granite', 'unknown preset -> default; nyc granite kerb');

// ---------------------------------------------------------------- the road material
const compile = (m) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(sh, null);
  return sh;
};
const pbr = () => ({ map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture(), size: 3 });
const plain = compile(createRoadMaterial(new THREE.Texture(), pbr()));
ok(!/street surface|vStP|sXsty/.test(plain.fragmentShader) && createRoadMaterial(new THREE.Texture(), pbr()).customProgramCacheKey() === 'roadster-road-pbr-2', 'street off: no street code, the old cache key');
ok(plain.fragmentShader.includes('diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rPaint);'), 'street off: the paint line the NYC sample anchors on is there');
const full = createRoadMaterial(new THREE.Texture(), pbr(), atl), fs = compile(full);
ok(/street surface/.test(fs.fragmentShader) && /textureGrad\(map, vMapUv \+ sTo0/.test(fs.fragmentShader) && /engineGbN = normal/.test(fs.fragmentShader) && /engineGbRoughness = roughnessFactor/.test(fs.fragmentShader), 'street on: surface block, anti-tiling, G-buffer normal and roughness rewritten');
ok(/flat varying vec4 vXs/.test(fs.vertexShader) && full.userData.street.uniforms.uSR2.value.z === atl.road.gutter, 'street on: crosswalk codes decoded in the vertex shader; uniforms from the preset');
const lite = createRoadMaterial(new THREE.Texture(), pbr(), resolveStreetStyle({ preset: 'atlanta', lite: true }));
const ls = compile(lite);
ok(lite.defines && 'STREET_LITE' in lite.defines && !/sTo0/.test(ls.fragmentShader) && lite.customProgramCacheKey() !== full.customProgramCacheKey(), 'lite: STREET_LITE define, no anti-tiling, its own program');

// ---------------------------------------------------------------- a procedural city with and without the style
const build = async (street, extra = {}) => {
  const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, forceProcedural: true, traffic: false, streaming: false, street, ...extra });
  await w.load(() => {});
  return w;
};
const tris = (w, name) => { let t = 0; w.group.traverse((m) => { if (m.isMesh && m.name === name) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return t; };
const meshes = (w, name) => { const a = []; w.group.traverse((m) => { if (m.isMesh && m.name === name) a.push(m); }); return a; };
const w0 = await build(false);
const w1 = await build('nyc');
ok(w0.street === null && meshes(w0, 'sidewalks+structures').every((m) => !m.geometry.attributes.aSt), 'off: no aSt attribute');
const sw = meshes(w1, 'sidewalks+structures');
const kinds = new Set();
let allSt = sw.length > 0;
for (const m of sw) { const a = m.geometry.attributes.aSt; if (!a || a.count !== m.geometry.attributes.position.count) { allSt = false; break; } for (let i = 0; i < a.count; i++) kinds.add(Math.round(a.getX(i))); }
ok(allSt, `aSt on every vertex of the ${sw.length} sidewalk tiles`);
ok([STREET_KIND.WALK, STREET_KIND.CORNER, STREET_KIND.KERB, STREET_KIND.FACE, STREET_KIND.RAMP, STREET_KIND.THROAT, STREET_KIND.BACK, STREET_KIND.OTHER].every((k) => kinds.has(k)), 'every sidewalk kind is built', [...kinds].join(','));
ok(w1.net.throatCount > 20 && tris(w1, 'sidewalks+structures') > tris(w0, 'sidewalks+structures'), `kerb profile and ${w1.net.throatCount} inlet throats`);
// junction boxes 12 mm below their arms; arms at the old height
let lo = Infinity, hi = -Infinity;
for (const m of meshes(w1, 'roads')) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + m.position.y; if (y > 1) continue; lo = Math.min(lo, y); hi = Math.max(hi, y); } }
ok(Math.abs(lo - 0.038) < 1e-3 && Math.abs(hi - 0.05) < 1e-3, 'ground ribbons at 0.05 m, junction boxes at 0.038 m', `${lo} ${hi}`);
// crosswalk codes as the vertex shader decodes them: every marked arm continental (no OSM data: the preset's style)
const codes = new Set(); let kerbs = 0;
for (const m of meshes(w1, 'roads')) {
  const a = m.geometry.attributes.aRoad2;
  for (let i = 0; i < a.count; i++) {
    let xw = a.getW(i); const k = xw >= 4194304 ? 1 : 0; xw -= k * 4194304; kerbs += k;
    codes.add(xw % 8); codes.add(Math.floor(xw / 8) % 8);
  }
}
ok(codes.has(CROSSWALK.ZEBRA) && !codes.has(CROSSWALK.LADDER) && kerbs > 0, 'no OSM crossings: the preset style on every arm, kerb flags set', [...codes].join(','));

// OSM crossings: one ladder crossing 8 m from a junction on a street, one mid-block 'lines' crossing
const R = w1.net.roads.find((r) => !r.st.minor && !r.bridge && r.ints.length >= 2 && r.st.sidewalk > 0 && r.ints[1].s - r.ints[0].s > 60);
const J = R.ints[0], P = (s) => { const i = R.pts.findIndex((_, k) => R.pp0.s[k + 1] >= s); const t = (s - R.pp0.s[i]) / R.pp0.d[i][2]; return [R.pts[i][0] + (R.pts[i + 1][0] - R.pts[i][0]) * t, R.pts[i][1] + (R.pts[i + 1][1] - R.pts[i][1]) * t]; };
const sx = J.s + J.r + 3, sm = (J.s + R.ints[1].s) / 2;
const c1 = P(sx), c2 = P(sm);
// assign again on the same network with two crossings (world coordinates)
const net = w1.net; net.crossIn = [[c1[0], c1[1], CROSSWALK.LADDER, 1], [c2[0], c2[1], CROSSWALK.LINES, -1]];
net.assignCrossings(net.roads);
const R2 = R;
const arm = R2.arms.get(`${Math.round(J.s * 10)}|1`);
ok(arm && arm.code === CROSSWALK.LADDER && Math.abs(arm.off - (J.r + 3)) < 0.2 && arm.t === 1, 'an OSM ladder crossing near a junction styles that arm at its distance', JSON.stringify(arm));
ok(R2.mids.length === 1 && Math.abs(R2.mids[0].s - sm) < 0.2 && R2.mids[0].code === CROSSWALK.LINES, 'a crossing far from junctions is mid-block');
ok(net.crossStats.mapped === 1 && net.crossStats.mids === 1 && net.crossStats.none > 0, 'arms without a crossing near signals only (the map has crossings)', JSON.stringify(net.crossStats));

// ---------------------------------------------------------------- the bake's tag mapping
ok(crossingStyle({ 'crossing:markings': 'ladder' }) === 3 && crossingStyle({ 'crossing:markings': 'zebra' }) === 2 && crossingStyle({ 'crossing:markings': 'no' }) === 1
  && crossingStyle({ 'crossing:markings': 'lines' }) === 4 && crossingStyle({ 'crossing:markings': 'dashes' }) === 5 && crossingStyle({ 'crossing:markings': 'surface' }) === 6
  && crossingStyle({ 'crossing:markings': 'ladder:skewed' }) === 7 && crossingStyle({ crossing: 'unmarked' }) === 1 && crossingStyle({ crossing: 'marked' }) === 0
  && crossingStyle({ crossing_ref: 'zebra' }) === 2 && crossingStyle({}) === -1, 'bake-map crossingStyle: OSM tags -> style codes');

console.error(failures ? `\n${failures} street-style check(s) FAILED` : '\nAll street-style checks passed.');
process.exit(failures ? 1 : 0);
