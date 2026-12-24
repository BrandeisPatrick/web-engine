// Dev-only (not in the build; /dev/building-kit.html): the building kit (samples/public/buildings/building-kit.glb, made
// by tools/blender/buildings/) as the engine's rules place it (world/Buildings.js, KitDress.js, KitMix.js) on a made-up
// street of forty buildings a side, in the engine's afternoon light with its post-processing: what a change to a piece or to
// a rule does to a whole street, in seconds. The street runs along X from 0, its middle at z = 0, 18 m between the walls.
// URL: ?mix=win-tripartite:2.4,cornice-corbel:0 (style.kitMix: a city's are in its folder's kit-mix.js) &old=share of pre-war buildings &shops=share with a shop &seed= &nokit &kinds=towers|houses
//      &t=hours &w=&h= (canvas, CSS px)
// window.__kit = { ready, view([x, y, z], [x, y, z]), counts() (what the kit draws), pieces() (placements by piece), find(name), near(name, i, side, out, up), gallery(regexp, gap, distance) }
import * as THREE from 'three';
import { Atmosphere, PostFX, TextureSets } from '@vibe/engine/render';
import { BuildingBuilder, BuildingHeights, BuildingKit, KitPlan, createFacadeMaterials, loadBuildingKit, loadPbrTextures, makeFacadeTextures, KIT_STRIDE } from '@vibe/engine/world';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const W = num('w', innerWidth), H = num('h', innerHeight), HALF = 9, WALK = 4, KERB = HALF - WALK;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, W / H, 0.1, 3200); // the city demos' camera
const T = window.__kit = { ready: false };
const kitMix = q.has('mix') ? Object.fromEntries(q.get('mix').split(',').map((e) => e.split(':')).map(([n, v]) => [n, +v])) : null;

// ------------------------------------------------------------------ the buildings
const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KINDS = [['retail', 8], ['commercial', 13, 'brick'], ['apartments', 15], ['yes', 17, 'brick'], ['office', 24], ['residential', 12, 'brick'], ['yes', 14, 'stone'], ['hotel', 27, 'stone'], ['apartments', 20], ['industrial', 9], ['commercial', 18, 'stone'], ['yes', 10], ['office', 44], ['residential', 11]];
// ?kinds=towers: glass towers and offices, wider; ?kinds=houses: houses behind a 5 m yard, a gap between them
const SETS = { towers: [['office', 74, 'glass'], ['office', 38], ['commercial', 120, 'glass'], ['hotel', 52], ['office', 26, 'glass'], ['office', 58]], houses: [['house', 7], ['detached', 8.5], ['house', 9.5, 'brick'], ['house', 6], ['detached', 10], ['house', 8, 'brick']] };
const set = SETS[q.get('kinds')], use = set || KINDS, wide = set === SETS.towers ? 3 : 1, yard = set === SETS.houses ? 5 : 0;
const blocks = [];
for (const side of [1, -1]) {
  const r = rand(num('seed', 7) * 97 + side);
  for (let i = 0, x = 0; i < (set ? 16 : 40); i++) {
    const [t, h, m = ''] = use[(i * 5 + (side > 0 ? 0 : 3)) % use.length], w = (yard ? 9 + Math.floor(r() * 3) * 1.5 : 9 + Math.floor(r() * 5) * 3) * wide, z0 = side * (HALF + yard), z1 = side * (HALF + yard + (yard ? 11 : 16 * Math.sqrt(wide)));
    blocks.push({ p: side > 0 ? [[x, z0], [x + w, z0], [x + w, z1], [x, z1]] : [[x, z1], [x + w, z1], [x + w, z0], [x, z0]], h: h + Math.floor(r() * 4), t, m, n: `b${i}${side}` });
    x += w + (yard ? 4 : r() < (set ? 0.5 : 0.25) ? (set ? 6 : 4) : 0);
  }
}
TextureSets.configure({ base: `${import.meta.env.BASE_URL}nyc/textures/`, manifestIds: true }); // the cities' wall photos
const kit = q.has('nokit') ? null : await loadBuildingKit(`${import.meta.env.BASE_URL}buildings/`);
const [tex, pbr] = [makeFacadeTextures(renderer), await loadPbrTextures(renderer, { size: 512 })];
const mats = createFacadeMaterials(tex, pbr, { massing: true, shops: kit && kit.shops });
const old = num('old', 0.6);
const B = new BuildingBuilder({ minX: -20, maxX: 900, minZ: -60, maxZ: 60 }, {
  streetAt: (x, z) => Math.abs(z) < HALF, roadAt: (x, z) => Math.abs(z) < KERB, detailGrid: [6, 1], kit,
  heights: new BuildingHeights(blocks.map((b) => ({ outer: b.p, holes: [], h: b.h, mh: 0, base: 0 }))), // what the windows mirror
  style: { massing: true, oldProb: () => old, storeProb: { prewar: num('shops', 0.75), other: num('shops', 0.55), curtain: num('shops', 0.4) }, kitMix },
});
blocks.forEach((b, i) => B.add({ ...b }, rand(4000 + i)));
for (const m of B.build(mats)) scene.add(m);
const BK = kit && new BuildingKit({ kit, renderer, uniforms: mats.facade.userData.uniforms });
if (BK) { scene.add(BK.group); B.cells.forEach((c, k) => BK.add(k, c.kit, c.lod)); }

// ------------------------------------------------------------------ the ground
const slab = (z0, z1, y, color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1100, 1, z1 - z0), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); m.position.set(400, y - 0.5, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); };
slab(-KERB, KERB, -0.15, 0x3c3d3f); slab(KERB, 120, 0, 0x8d8a82); slab(-120, -KERB, 0, 0x8d8a82);

// ------------------------------------------------------------------ light and post-processing (a city's desktop tier)
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: num('t', 15.5), cloudStyle: 'cumulus', lowSunEnv: true, maxCasterHeight: 120, shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048 } });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa', ao: { radius: 1.2, thickness: 1.2, samples: 6 }, look: { aoLit: 0.75, aoTint: [0, 0.02, 0.05] } });
postfx.aoPass.enabled = postfx.bloomPass.enabled = true;
postfx.setTimeOfDay(atmo.darkness);
const frame = (dt) => { mats.facade.userData.uniforms.uNight.value = atmo.windowGlow; for (const c of B.cells) if (c.lod) c.lod.update(camera); if (BK) BK.update(dt, camera.position, atmo.darkness, atmo.windowGlow); atmo.update(camera.position, dt); postfx.render(dt); };
/** Stand at pos and look at `at`: enough frames for the kit's upload, TAA and the eye. */
T.view = (pos, at, frames = 40) => {
  camera.position.set(...pos); camera.lookAt(...at); camera.updateMatrixWorld();
  for (let i = 0; i < frames; i++) frame(1 / 60);
};
T.counts = () => (BK ? { ...BK.counts, calls: renderer.info.render.calls } : null);
T.pieces = () => { const o = {}; if (kit) for (const c of B.cells) for (let i = 0; i < c.kit.n; i++) { const n = kit.names[c.kit.a[i * KIT_STRIDE]]; o[n] = (o[n] || 0) + 1; } return o; };
/** Where a piece stands: [x, y, z, outward x, z] of each placement; T.near(name, i, side, out, up): stand before the i-th. */
T.find = (name) => { const o = [], id = kit.index[name]; for (const c of B.cells) for (let i = 0, A = c.kit.a; i < c.kit.n; i++) if (A[i * KIT_STRIDE] === id) o.push([1, 2, 3, 4, 5].map((k) => A[i * KIT_STRIDE + k])); return o; };
T.near = (name, i = 0, side = 3, out = 7, up = 0) => { const f = T.find(name), p = f[Math.min(i, f.length - 1)]; if (p) { const [x, y, z, ox, oz] = p; T.view([x - oz * side + ox * out, Math.max(1.6, y + up), z + ox * side + oz * out], [x + oz * 1.2, y + 1.4, z - ox * 1.2], 14); } return p || null; };
/** The pieces named (a regular expression) in a row on their own, 60 m before the street's end: T.gallery('^house-', 4); each at its nominal size. */
T.gallery = (re, gap = 1.2, d = 1) => {
  const plan = new KitPlan(), names = kit.names.filter((n) => new RegExp(re).test(n) && !n.endsWith('~m'));
  let x = -100, end = x;
  for (const n of names) {
    const m = kit.pieces[n].meta, w = m.sx > 0 ? m.sx : m.W || m.L || 1, mid = m.sx > 0 || /centred/.test(m.note || '') ? w / 2 : 0;
    plan.put(kit.index[n], x + mid, 0.02, 0, 0, 1, 0, 0, 1, 1, 0.5, x, 0, 0xffffff & 0xe0d8c8, 0xd8d4c8, 0x7a3a28); x += w + gap; end = x;
  }
  BK.remove('gallery'); BK.add('gallery', plan);
  const w = end - gap + 100; T.view([-100 + w / 2, 2.6, (w / 2 / Math.tan((camera.fov * Math.PI) / 360) / camera.aspect + 1) * d], [-100 + w / 2, 1.9, 0], 16);
  return names;
};
T.camera = camera; T.scene = scene; T.builder = B;
T.view([20, 1.7, -4], [50, 6, 9], 4);
T.ready = true;
