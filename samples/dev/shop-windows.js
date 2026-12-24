// Dev-only (not in the build; /dev/shop-windows.html): a street of shops as the cities build it (Buildings.js near
// level, the building kit on it, world/Signs.js' brands over the bays), for the pictures behind the shop glass
// (world/ShopWindows.js, made by tools/blender/buildings/shops.py), in the engine's own late-afternoon light with its
// post-processing and TAA (a city's grade differs: judge the final look there). The street runs along +X at z < 0, the walls stand on z = 0 facing -Z.
// URL: ?t=hours &w=&h= (canvas, CSS px) &shop=<a SHOP_KINDS name> (every bay that shop)
// window.__shops = { ready, view(pos, at) (each [x, y, z]), night(on), bays (each { x, name, shop }), stats() }
import * as THREE from 'three';
import { Atmosphere, PostFX } from '@vibe/engine/render';
import { BuildingBuilder, BuildingKit, Signs, SHOP_KINDS, createFacadeMaterials, enableFacadeDetail, loadBuildingKit, loadPbrTextures, loadSigns, makeFacadeTextures, KIT_STRIDE } from '@vibe/engine/world';

const q = new URLSearchParams(location.search), base = import.meta.env.BASE_URL;
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, W / H, 0.1, 3200); // the city demos' camera
const T = window.__shops = { ready: false };

// ------------------------------------------------------------------ the street
const [kit, S, pbr] = await Promise.all([loadBuildingKit(`${base}buildings/`), loadSigns(`${base}atlanta/signs/`, { renderer }), loadPbrTextures(renderer, { size: 1024 })]);
const mats = createFacadeMaterials(makeFacadeTextures(renderer), pbr, { massing: true, shops: kit.shops });
enableFacadeDetail(mats, { dimRooms: 0.3, shades: 0.45, grime: 1, variety: 1, cast: 1 });
const B = new BuildingBuilder({ minX: -20, maxX: 420, minZ: -40, maxZ: 60 }, { streetAt: (x, z) => z < 0, detailGrid: [1, 1], kit, style: { massing: true, storeProb: { prewar: 1, other: 1 } } });
const rnd = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (let i = 0, x = 0; i < 16; i++) {
  const w = 16 + (i % 3) * 5;
  B.add({ p: [[x, 0], [x + w, 0], [x + w, 18], [x, 18]], h: 8 + (i % 4) * 3, t: 'retail', m: i % 2 ? 'brick' : '', n: `s${i}` }, rnd(1000 + i));
  x += w + (i % 4 === 3 ? 6 : 0);
}
scene.add(...B.build(mats));
const cell = B.cells.find((c) => c.kit && c.kit.n), plan = cell.kit, K = new BuildingKit({ kit, renderer, uniforms: mats.uniforms }), signs = new Signs({ ...S, kit: K, range: 260 });
scene.add(K.group, signs.group);
const box = (x0, x1, y0, y1, z0, z1, color) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new THREE.MeshStandardMaterial({ color, roughness: 0.92 }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; scene.add(m);
};
box(-60, 480, -0.3, 0, -5, 0, 0x8f8b82); box(-60, 480, -0.5, -0.15, -19, -5, 0x3c3d3f); box(-60, 480, -0.3, 0, -24, -19, 0x8f8b82); // walk, street, walk
box(-60, 480, 0, 11, -44, -24, 0x6d5a4c); // the other side of the street
K.add('street', plan, cell.lod);
if (q.has('shop')) K.nameShop(plan, SHOP_KINDS.indexOf(q.get('shop')), () => true);

// ------------------------------------------------------------------ light and post-processing (the engine's defaults)
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: q.has('t') ? +q.get('t') : 17.55, shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048 } });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa' });
postfx.aoPass.enabled = postfx.bloomPass.enabled = true;
const frame = (dt) => {
  mats.uniforms.uNight.value = atmo.windowGlow; atmo.update(camera.position, dt);
  K.update(dt, camera.position, atmo.darkness, atmo.windowGlow);
  if (!q.has('shop')) signs.update(dt, camera.position, atmo.darkness, { atmo });
  postfx.render(dt);
};
/** Stand at pos and look at `at` (each [x, y, z]); enough frames for TAA, the eye and the kit's uploads. */
T.view = (pos, at, frames = 60) => { camera.position.set(...pos); camera.lookAt(...at); camera.updateMatrixWorld(); for (let i = 0; i < frames; i++) frame(1 / 60); };
T.time = (h) => { atmo.setTimeOfDay(h); postfx.setTimeOfDay(atmo.darkness); };
T.bays = () => Array.from({ length: plan.shops.length / 2 }, (_, i) => { const o = plan.shops[i * 2] * KIT_STRIDE, A = plan.a, c = Math.floor(A[o + 10]); return { x: A[o + 1], name: kit.names[A[o]], shop: SHOP_KINDS[c % 16], v: c >> 4 }; });
T.stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sun: atmo.sunDir.toArray().map((v) => +v.toFixed(2)), samplers: renderer.info.programs.map((p) => { const gl = renderer.getContext(); let s = 0; for (let i = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY].includes(gl.getActiveUniform(p.program, i).type)) s++; return [p.name, s]; }).sort((a, b) => b[1] - a[1]).slice(0, 5) });
postfx.setTimeOfDay(atmo.darkness);
T.view([20, 1.4, -8], [22, 1.9, 0]);
T.ready = true;
