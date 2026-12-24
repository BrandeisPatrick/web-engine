// Dev-only check of a city's landmark models (not in the build; /dev/landmarks.html): the files of
// samples/public/<city>/landmarks/ at their origins on flat ground, the map's buildings near them as grey blocks,
// under the engine's Atmosphere at the city's hour (samples/<city>-drive/dress.js) with the desktop tier's
// post-processing as the city runs it (G-buffer, TAA, AO, the city's grade and lens; Atlanta's light shafts).
// URL: ?city=atlanta|chicago|nyc|miami (CITIES; default atlanta)
//      &view=<name> (VIEWS: all, all-shade, and per landmark <id>-foot, <id>-500, each also -shade, and <id>-crown:
//      its top through a long lens, the stadium's east window)
//      &lod=auto|near|mid|far (auto: the manifest's switch distances) &t=hours &boxes=near|all|none &shot=1 (no UI)
//      &w=&h= (canvas size at pixel ratio 1). Drag to orbit.
//      A set with cluster LOD files (Atlanta) draws them (render/ClusterLOD.js, the desktop tier's 2 px, the dense
//      hierarchies); &noclod: its three levels, &nodense: no dense ones, &error=px: another threshold. `lod` then only
//      reads 'clusters'.
// window.__lm = { ready, views, set({ view, lod, t }, frames) -> Promise (after the picture settles), info() }
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tierSettings } from '@vibe/engine/core';
import { Atmosphere, ClusterLODBatch, PostFX } from '@vibe/engine/render';
import { lightLandmarks, loadLandmarks } from '../shared/city-landmarks.js';

const q = new URLSearchParams(location.search);
if (q.get('shot')) document.body.classList.add('shot');
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
// per city: its folder, its hour, its sky and grade (the city's dress.js), the desktop tier's post-processing as the
// city's main.js overrides it (no SSR here: the ground is a plain plane)
const BASE = import.meta.env.BASE_URL;
const CITIES = {
  async atlanta({ camera, S }) {
    const d = await import('../atlanta-drive/dress.js');
    return { base: d.ATL, time: d.ATL_TIME, atmosphere: (await d.atlantaWorld({ camera, S })).atmosphere, postfx: d.atlantaPostFX() };
  },
  async chicago({ camera, S }) {
    const d = await import('../chicago-drive/dress.js');
    return { base: `${BASE}chicago/`, time: d.MORNING, atmosphere: (await d.chicagoWorld({ camera, S, params: q })).atmosphere, postfx: d.chicagoPostFX({ S }) };
  },
  // the two night cities: their hour and sun, a plain grade (their windows: the night layer, lit by the sky's windowGlow)
  async nyc({ camera, S }) {
    const d = await import('../nyc-night/look.js');
    return { base: `${BASE}nyc/`, time: d.DUSK_HOURS, atmosphere: { camera, shadows: S.shadows, sun: d.NYC_SUN, looks: d.duskLooks('open'), skyGain: 0.2 }, postfx: {} };
  },
  async miami({ camera, S }) {
    return { base: `${BASE}miami/`, time: 'dusk', atmosphere: { camera, shadows: S.shadows, cloudStyle: 'lit', lowSunEnv: true, twilightKey: true }, postfx: {} };
  },
};
const CITY = CITIES[q.get('city')] ? q.get('city') : 'atlanta';
document.title = `${CITY[0].toUpperCase()}${CITY.slice(1)} landmarks (dev)`;
const S = tierSettings('desktop', {
  shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048, farInterval: 4 },
  postfx: { ssr: false, volumetric: CITY === 'atlanta' ? { scale: 0.25, steps: 10, maxDistance: 260, intensity: 0.45, density: 1 } : false },
  atl: { treeHero: false, casterHeight: 320 },
});
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(q.get('w') ? 1 : Math.min(1.5, devicePixelRatio)); renderer.setSize(W, H);
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, W / H, 0.5, 3200); // the city's lens and far plane
const controls = new OrbitControls(camera, renderer.domElement);

const city = await CITIES[CITY]({ camera, S });
const atmo = new Atmosphere({ ...city.atmosphere, scene, renderer, timeOfDay: q.has('t') ? +q.get('t') : city.time });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: renderer.getPixelRatio(), ...S.postfx, ...city.postfx });
postfx.aoPass.enabled = !!S.passes.ao; postfx.bloomPass.enabled = S.passes.bloom !== false;
postfx.setTimeOfDay(atmo.darkness);

// ------------------------------------------------------------------ the models: three levels each, switched by distance
const set = await loadLandmarks(`${city.base}landmarks/`, { anisotropy: S.textures.anisotropy, clusters: !q.has('noclod'), dense: !q.has('nodense') });
const { manifest, marks: loaded } = set;
const SWITCH = manifest.switch || { mid: 400, far: 1200 };
const marks = await loaded;
const lit = await lightLandmarks(set, `${city.base}landmarks/`); // New York, Miami: the windows at night
const batch = set.clustered ? new ClusterLODBatch({ threshold: +(q.get('error') || S.lod.error), shadow: true }) : null;
for (const m of marks) {
  m.replaces = [].concat(manifest.landmarks[m.id].replaces.name);
  if (batch) { batch.add(m.lod, new THREE.Matrix4().makeTranslation(m.x, 0, m.z)); continue; }
  const root = m.scene; // in the bake frame, no turn
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  root.position.set(m.x, 0, m.z);
  scene.add(root);
}
if (batch) scene.add(batch.build());

// ------------------------------------------------------------------ the views, on the sunlit side and the shaded one
// foot: from the street at its foot, the ground at the bottom of the picture, as a car's camera sees it; 500: the
// whole building from 500 m; crown: its top from the street through a long lens, still at the near level (not a
// view a car has; the stadium's is its east window); all: the set from 2 km. Sunlit: the camera 28 degrees off the
// sun's side; -shade: 28 degrees off the far side (the other way for a landmark with another in that line).
const EYE = 1.6, sun = Math.atan2(atmo.sunDir.z, atmo.sunDir.x), off = 28 * Math.PI / 180;
const SIDE = { 'tower-twin': -1 };
const VIEWS = {};
const core = marks.filter((m) => Math.hypot(m.x, m.z) < 5000); // not Atlanta's pair far in the north
const centre = core.reduce((c, m) => ({ x: c.x + m.x / core.length, z: c.z + m.z / core.length }), { x: 0, z: 0 });
for (const [tag, base, turn] of [['', sun, off], ['-shade', sun + Math.PI, -off]]) {
  const from = (c, d, a = base + turn) => [c.x + Math.cos(a) * d, EYE, c.z + Math.sin(a) * d];
  VIEWS[`all${tag}`] = { eye: from(centre, 2000), target: [centre.x, 120, centre.z] };
  for (const m of marks) {
    const d = m.r + 30, a = base + turn * (SIDE[m.id] || 1);
    VIEWS[`${m.id}-foot${tag}`] = { eye: from(m, d, a), target: [m.x, EYE + d * Math.tan(27 * Math.PI / 180), m.z], of: m };
    VIEWS[`${m.id}-500${tag}`] = { eye: from(m, 500, a), target: [m.x, m.h * 0.42, m.z], of: m };
    if (tag) continue;
    VIEWS[`${m.id}-crown`] = m.id === 'stadium' ? { eye: [m.x + 300, EYE, m.z + 70], target: [m.x + 120, 40, m.z], of: m }
      : m.h > 150 ? { eye: from(m, 300, a), target: [m.x, m.h * 0.9, m.z], fov: 16, of: m }
        : { eye: from(m, 170, a), target: [m.x, m.h * 0.66, m.z], fov: 24, of: m };
  }
}

// ------------------------------------------------------------------ flat ground; the map's other buildings as grey blocks
const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5d5c58, roughness: 0.95 }));
ground.receiveShadow = true; scene.add(ground);
const boxes = q.get('boxes') || 'near';
if (boxes !== 'none') {
  const map = await fetch(`${city.base}map/city.json`).then((r) => r.json());
  const mine = new Set(marks.flatMap((m) => m.replaces));
  // near: within 240 m of a landmark and no part of it within 45 m of a line from one of its cameras to it
  const lines = Object.values(VIEWS).filter((v) => v.of).map((v) => [v.eye[0], v.eye[2], v.of.x - v.eye[0], v.of.z - v.eye[2]]);
  const inWay = (x, z, r) => lines.some(([ax, az, dx, dz]) => {
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - t * dx, z - az - t * dz) < 45 + r;
  });
  const clear = (x, z, r) => marks.some((m) => Math.hypot(x - m.x, z - m.z) < 240) && !inWay(x, z, r);
  const geos = [];
  for (const b of map.buildings) {
    if (mine.has(b.n) || !b.p || b.p.length < 3) continue;
    const cx = b.p.reduce((s, p) => s + p[0], 0) / b.p.length, cz = b.p.reduce((s, p) => s + p[1], 0) / b.p.length;
    if (boxes === 'near' && !clear(cx, cz, Math.max(...b.p.map((p) => Math.hypot(p[0] - cx, p[1] - cz))))) continue;
    const y0 = b.mh || 0, g = new THREE.ExtrudeGeometry(new THREE.Shape(b.p.map((p) => new THREE.Vector2(p[0], -p[1]))), { depth: b.h - y0, bevelEnabled: false });
    geos.push(g.rotateX(-Math.PI / 2).translate(0, y0, 0));
  }
  const blocks = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0x9a9894, roughness: 0.9 }));
  blocks.castShadow = blocks.receiveShadow = true; scene.add(blocks);
}

// ------------------------------------------------------------------ state, the loop
const state = { view: q.get('view') || 'all', lod: q.get('lod') || 'auto' };
function look(name) {
  const v = VIEWS[name] || VIEWS.all;
  camera.fov = v.fov || 62; camera.updateProjectionMatrix();
  camera.position.set(...v.eye); controls.target.set(...v.target); controls.update();
  if (postfx.history) postfx.history.reset();
}
function level(m) {
  if (batch) return 'clusters';
  if (state.lod !== 'auto') return state.lod;
  const d = Math.hypot(camera.position.x - m.x, camera.position.z - m.z);
  return d < SWITCH.mid ? 'near' : d < SWITCH.far ? 'mid' : 'far';
}
const L0 = { ready: false, frames: 0, views: Object.keys(VIEWS), camera, atmo, postfx, renderer };
window.__lm = L0;
/** Change the view, the level or the hour; resolves after `frames` drawn frames (TAA and the shadow maps settled). */
L0.set = (o = {}, frames = 40) => {
  Object.assign(state, o);
  if (o.t != null) { atmo.setTimeOfDay(+o.t); postfx.setTimeOfDay(atmo.darkness); }
  if (o.view) look(state.view);
  const until = L0.frames + frames;
  return new Promise((res) => { const wait = () => (L0.frames >= until ? res(L0.info()) : requestAnimationFrame(wait)); wait(); });
};
L0.info = () => ({ ...state, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, levels: Object.fromEntries(marks.map((m) => [m.id, level(m)])), ...(batch && { clusters: { ...batch.stats } }) });
look(state.view);
const ui = { view: document.getElementById('view'), lod: document.getElementById('lod'), stats: document.getElementById('stats') };
for (const n of L0.views) ui.view.add(new Option(n, n, false, n === state.view));
ui.lod.value = state.lod;
ui.view.onchange = () => L0.set({ view: ui.view.value });
ui.lod.onchange = () => L0.set({ lod: ui.lod.value });
let last = performance.now();
const size = new THREE.Vector2();
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  renderer.info.reset();
  controls.update(); camera.updateMatrixWorld();
  if (batch) batch.update(camera, renderer.getDrawingBufferSize(size).y);
  else for (const m of marks) { const on = level(m); for (const k in m.levels) m.levels[k].visible = k === on; }
  atmo.update(camera.position, dt);
  if (lit) lit.uNight.value = atmo.windowGlow;
  postfx.render(dt);
  if (++L0.frames === 60) L0.ready = true;
  if (L0.frames % 30 === 0) {
    const i = L0.info();
    ui.stats.textContent = `${i.calls} draw calls, ${i.triangles.toLocaleString()} triangles · ` + (batch ? `cluster LOD: ${i.clusters.clusters} clusters, ${i.clusters.triangles} triangles, ${i.clusters.ms.toFixed(3)} ms`
      : marks.map((m) => `${m.id} ${i.levels[m.id]} (${m.triangles[i.levels[m.id]]})`).join(', '));
  }
});
addEventListener('resize', () => {
  if (q.get('w')) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
  postfx.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
});
