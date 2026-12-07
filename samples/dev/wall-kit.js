// Dev-only (not in the build; /dev/wall-kit.html): the retaining-wall kit (samples/public/roadside/wall-kit.glb, made
// by tools/blender/roadside/wall_kit.py) assembled by its placing rules into a 120 m wall 6 m tall beside a concrete
// road, in Atlanta's light (samples/atlanta-drive/dress.js) with the engine's post-processing and TAA. The cities'
// placement code is to be written from this page: plan() is the rules, batch() and faceStrip() how they are drawn.
// The wall's frame, as the kit's: it runs along -Z from z = 0, its face is the plane x = 0 looking +X, the road is y = 0.
// URL: ?side=shade|sun (the face looks away from the low sun, or into it) &t=hours &w=&h= (canvas, CSS px)
//      &bare=1 (no tones, marks or vines: what the pieces alone give)
// window.__wall = { ready, view(pos, at) (each [metres off the face, up, along the wall]), drive(pos, at, kmh, frames, from) }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Atmosphere, PostFX } from '@vibe/engine/render';
import { ATL_TIME, atlantaWorld, atlantaPostFX } from '../atlanta-drive/dress.js';

const q = new URLSearchParams(location.search);
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight), bare = q.has('bare');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, W / H, 0.1, 3200); // the city demos' camera
const T = window.__wall = { ready: false };

// ------------------------------------------------------------------ the kit: piece -> { near, far }
// a level is a list of { geo, mat }; a piece without a far level draws nothing far away (each node's userData says
// what the piece is, its size, its origin and how it is placed)
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}roadside/wall-kit.glb`);
const kit = {}, mats = {};
const plain = (g) => { // the file's packed attributes as float arrays (mergeGeometries wants plain ones)
  const out = new THREE.BufferGeometry().setIndex(Array.from(g.index.array));
  for (const k of ['position', 'normal', 'uv']) {
    const a = g.attributes[k], n = a.itemSize, f = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j);
    out.setAttribute(k, new THREE.BufferAttribute(f, n));
  }
  return out;
};
for (const node of gltf.scene.children) {
  const [name, far] = node.userData.name.split('.'), level = [];
  node.traverse((m) => { if (m.isMesh) { level.push({ geo: plain(m.geometry), mat: m.material }); mats[m.material.name] = m.material; } });
  (kit[name] ||= {})[far ? 'far' : 'near'] = level;
}
for (const m of Object.values(mats)) for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) m[k].anisotropy = 8; // seen along the wall
Object.assign(mats.Stain, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); // blended marks lie on the face
const faceMat = Object.assign(mats.WallFace.clone(), { vertexColors: true }); // the strip's tones

// ------------------------------------------------------------------ the placing rules (wall_pieces.py has the table)
const LEN = 120, TALL = 6, PANEL = 6, LIFT = 3, POUR = 0.813; // POUR: the foot barrier's top, the face tile's v = 0
const hash = (a, b = 0) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };

/** What stands where: { piece, s (metres along), y, x (off the face line), du (its strip moved along u) }. */
function plan() {
  const items = [], put = (piece, s, y = 0, o) => items.push({ piece, s, y, ...o });
  for (let s = 0, n = 0; s <= LEN; s += PANEL, n++) {
    for (let k = 0; POUR + k < TALL - 0.2; k++) put('wall-pilaster', s, POUR + k, { du: ((k + 2 * n) % 6) / 6 }); // a joint: lifts, never the same two
    put('wall-pilaster-cap', s, TALL);
    if (s === LEN) break;
    put('wall-barrier', s); put('wall-coping', s, TALL);
    if (!bare) put('wall-grime', s, POUR);
  }
  // the top: a fence on one half (a street's verge behind it), a parapet with a rail on the other (a sidewalk)
  for (let s = 0; s < LEN / 2; s += 3) put('wall-fence', s, TALL);
  put('wall-fence-post', LEN / 2, TALL);
  for (let s = LEN / 2, n = 0; s < LEN; s += 3, n++) put('wall-parapet', s, TALL, { du: 0.5 * (n % 2) });
  // weep outlets every 12 m, a wall light every 30 m: each rusts down the face
  for (let s = 9; s < LEN; s += 12) { put('wall-drain', s, 2.6); if (!bare) put('wall-rust', s, 2.37); }
  for (let s = 15; s < LEN; s += 30) { put('wall-light', s, 4.6); if (!bare) put('wall-rust', s, 4.42); }
  if (bare) return items;
  // water leaves the top at the coping's joints (every 1.5 m): a short streak under one in three, a long stain now and then
  for (let s = 1.5, j = 0; s < LEN; s += 1.5, j++) {
    if (s % PANEL === 0) continue; // a pilaster stands there
    const r = hash(j, 7);
    if (r < 0.06) put('wall-stain', s, TALL - 0.02); else if (r < 0.36) put('wall-streak', s, TALL - 0.02);
  }
  // a patch on one panel in three: a repair anywhere, paint within reach of the ground, a damp bloom low down
  for (let n = 1; n < LEN / PANEL; n += 3) {
    const kind = 'abc'[Math.floor(hash(n, 3) * 3)], s = n * PANEL + 1.8 + 2.4 * hash(n, 5);
    put(`wall-patch-${kind}`, s, { a: 3.4 + 1.2 * hash(n, 9), b: 2.2, c: 1.7 }[kind]);
  }
  // vines come over the top from the verge, in clumps; over a parapet they hang from its top (0.80 up, 0.13 back)
  [['a', 20], ['c', 24.5], ['b', 41], ['a', 52]].forEach(([v, s]) => put(`wall-vine-${v}`, s, TALL));
  put('wall-vine-c', 84, TALL + 0.80, { x: -0.13 }); put('wall-vine-a', 87.5, TALL + 0.80, { x: -0.13 });
  return items;
}

/** The items of one level merged into a mesh per material. */
function batch(items, level) {
  const by = new Map(), group = new THREE.Group();
  for (const it of items) for (const { geo, mat } of kit[it.piece][level] || []) {
    const g = geo.clone().translate(it.x || 0, it.y, -it.s);
    if (it.du) for (let i = 0, uv = g.attributes.uv; i < uv.count; i++) uv.setX(i, uv.getX(i) + it.du);
    if (!by.has(mat)) by.set(mat, []);
    by.get(mat).push(g);
  }
  for (const [mat, geos] of by) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.castShadow = mesh.receiveShadow = !mat.transparent;
    mesh.renderOrder = mat.transparent ? 1 : 0; // marks and fabric after the wall
    group.add(mesh);
  }
  return group;
}

/** The face: one strip on the tile (u = metres along / 6, v = -metres above the pour line / 3), cut at every panel and
 *  lift so each pour takes its own tone, darker toward the foot (road spray) and under the coping (its shade, damp). */
function faceStrip() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const ys = [0, POUR + 1.2, TALL - 0.6, TALL];
  for (let y = POUR + LIFT; y < TALL - 0.6; y += LIFT) ys.push(y);
  ys.sort((a, b) => a - b);
  const edge = (y) => 1 - 0.2 * Math.max(0, 1 - y / (POUR + 1.2)) - 0.18 * Math.max(0, 1 - (TALL - y) / 0.6);
  for (let s = 0, n = 0; s < LEN; s += PANEL, n++) for (let k = 0; k + 1 < ys.length; k++) {
    const y0 = ys[k], y1 = ys[k + 1], i = pos.length / 3;
    const lift = Math.floor(((y0 + y1) / 2 - POUR) / LIFT);
    const tone = bare ? 1 : 0.84 + 0.26 * hash(n, lift), warm = bare ? 0 : 0.05 * (hash(lift, n) - 0.5); // each pour its own grey, a little warmer or cooler
    for (const [a, y] of [[s, y0], [s + PANEL, y0], [s + PANEL, y1], [s, y1]]) {
      const t = bare ? 1 : tone * edge(y);
      pos.push(0, y, -a); nor.push(1, 0, 0); uv.push(a / PANEL, -(y - POUR) / LIFT); col.push(t * (1 + warm), t, t * (1 - warm));
    }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry().setIndex(idx);
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const mesh = new THREE.Mesh(g, faceMat);
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ the wall: 30 m sections, each with a near and a far level
const wall = new THREE.Group(), items = plan(), SECTION = 30, FAR_FROM = 90;
for (let s0 = 0; s0 < LEN; s0 += SECTION) {
  const mine = items.filter((it) => it.s >= s0 && (it.s < s0 + SECTION || (it.s === LEN && s0 + SECTION === LEN)));
  const lod = new THREE.LOD();
  lod.position.set(0, TALL / 2, -s0 - SECTION / 2); // measured from the section's middle
  for (const [level, from] of [['near', 0], ['far', FAR_FROM]]) {
    const g = batch(mine, level);
    g.position.copy(lod.position).negate();
    lod.addLevel(g, from);
  }
  wall.add(lod);
}
wall.add(faceStrip());
const solid = (x0, x1, y0, y1, color, len = LEN + 200) => { // plain boxes along the wall: what it holds back, the road, the ground
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, len), new THREE.MeshStandardMaterial({ color, roughness: 0.92 }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -LEN / 2);
  m.castShadow = m.receiveShadow = true;
  return m;
};
wall.add(solid(-60, -0.002, -1, TALL + 0.2, 0x6f6e68, LEN), solid(0, 16, -1, 0, 0x8a8883), solid(16, 400, -1, -0.02, 0x4b4f3a)); // the street's top is inside the coping
// the low sun stands in the west-south-west (-X): the face looks +X into the shade, or turned round into the sun
if (q.get('side') === 'sun') { wall.rotation.y = Math.PI; wall.position.z = -LEN; }
scene.add(wall);
wall.updateMatrixWorld(true);

// ------------------------------------------------------------------ Atlanta's light and post-processing (the desktop tier's)
const S = { shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048 }, atl: { casterHeight: 320 } };
const atmo = new Atmosphere({ ...(await atlantaWorld({ camera, S })).atmosphere, scene, renderer, timeOfDay: q.has('t') ? +q.get('t') : ATL_TIME });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa', ...atlantaPostFX() });
postfx.aoPass.enabled = postfx.bloomPass.enabled = true;
postfx.setTimeOfDay(atmo.darkness);
mats.Lamp.emissiveIntensity = atmo.darkness > 0.5 ? 8 : 0.2; // the wall lights come on at night

const at = (p) => wall.localToWorld(new THREE.Vector3(p[0], p[1], -p[2]));
const frame = (dt) => { atmo.update(camera.position, dt); postfx.render(dt); };
/** Stand at pos and look at `at` (each [metres off the face, up, along the wall]); enough frames for TAA and the eye. */
T.view = (pos, target, frames = 48) => {
  camera.position.copy(at(pos)); camera.lookAt(at(target)); camera.updateMatrixWorld();
  for (let i = 0; i < frames; i++) frame(1 / 60);
};
/** Drive along the wall at kmh from pos: `frames` frames at 60 a second, starting with frame `from` (the picture left is the last one). */
T.drive = (pos, target, kmh, frames, from = 0) => {
  for (let i = from; i < from + frames; i++) {
    const d = (kmh / 3.6 / 60) * i;
    camera.position.copy(at([pos[0], pos[1], pos[2] + d])); camera.lookAt(at([target[0], target[1], target[2] + d])); camera.updateMatrixWorld();
    frame(1 / 60);
  }
};
T.stats = () => ({ items: items.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sun: atmo.sunDir.toArray().map((v) => +v.toFixed(3)) });
T.view([8, 1.2, 4], [1.5, 2.6, 60]); // a driver's eye, for whoever opens the page
T.ready = true;
