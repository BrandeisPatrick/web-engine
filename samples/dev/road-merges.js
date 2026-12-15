// Dev-only viewer of freeway merges, exits and lane tapers (world/RoadMerges.js; not in the build; /dev/road-merges.html):
// the synthetic freeway of test/fixtures/road-merges.json, or any city.json, with traffic. test/browser/road-merges.mjs
// takes its pictures. URL: ?map=<url> (default: the fixture) &deck=1 (the fixture's freeway on decks) &base=<URL of
// another src/ folder, e.g. /@fs/...> (draw it with that engine: before / after) &w=&h= (canvas, CSS px) &t=hours
// window.__rm = { world, ready, view(x, y, z, tx, ty, tz) (bake frame), run(seconds) (traffic), stats() }
import * as THREE from 'three';
import * as world0 from '@vibe/engine/world';
import * as render0 from '@vibe/engine/render';
import fixture from '../../test/fixtures/road-merges.json';

const q = new URLSearchParams(location.search);
const base = q.get('base');
const { MapWorld } = base ? await import(/* @vite-ignore */ `${base}/world/index.js`) : world0;
const { PostFX } = base ? await import(/* @vite-ignore */ `${base}/render/index.js`) : render0;
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 6000);
const map = q.get('map') ? await (await fetch(q.get('map'))).json() : structuredClone(fixture);
if (q.get('deck')) for (const r of map.roads) if (/^motorway/.test(r.c)) { r.b = 1; r.ly = 1; }
const world = new MapWorld({
  scene, renderer, data: { map, farlandUrl: false }, terrain: false, filler: false, timeOfDay: q.has('t') ? +q.get('t') : 15,
  atmosphere: { camera }, spawn: { at: { x: 0, z: 0 } }, traffic: { count: 160, seed: 5, worker: false, area: { recycleRadius: 900, spawnRadius: 800 } },
});
const T = { world, ready: false };
window.__rm = T;
await world.load();
world.setSize(W, H, 1);
const postfx = new PostFX(renderer, scene, camera, { atmosphere: world.atmo, width: W, height: H, pixelRatio: 1 });
postfx.setTimeOfDay(world.atmo.darkness);
const o = world.offset || { x: 0, z: 0 };
T.view = (x, y, z, tx, ty, tz) => {
  camera.position.set(x - o.x, y, z - o.z); camera.lookAt(tx - o.x, ty, tz - o.z); camera.updateMatrixWorld();
  for (let i = 0; i < 4; i++) { world.update(0, camera.position); postfx.render(0); }
};
T.run = (sec) => { for (let t = 0; t < sec; t += 1 / 30) world.update(1 / 30, camera.position); postfx.render(0); };
T.stats = () => ({ merges: world.net.merges || null, gores: world.net.goreCount, offset: o });
T.ready = true;
