// Dev-only viewer of a map that is not a square (city.json v2; not in the build; /dev/map-outline.html): the L-shaped
// test/fixtures/map-outline.json, or any city.json, with the edge wall's colliders drawn (red, 4 m of their height)
// and the whole corner map (samples/shared/city-minimap.js: the outline, uncharted land as paper) in the top-left
// corner. test/browser/map-outline.mjs takes its pictures. URL: ?map=<url> (default: the fixture) &w=&h= (CSS px)
// window.__mo = { world, ready, view(x, y, z, tx, ty, tz) (bake frame), stats() }
import * as THREE from 'three';
import { MapWorld } from '@vibe/engine/world';
import { UILayer } from '@vibe/engine/ui';
import { cityMinimap } from '../shared/city-minimap.js';
import fixture from '../../test/fixtures/map-outline.json';

const q = new URLSearchParams(location.search);
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, W / H, 0.5, 8000);
const map = q.get('map') ? await (await fetch(q.get('map'))).json() : structuredClone(fixture);
const world = new MapWorld({ scene, renderer, data: { map, farlandUrl: false }, terrain: false, timeOfDay: 15, atmosphere: { camera }, traffic: false, streaming: false });
const T = { world, ready: false };
window.__mo = T;
await world.load();
world.setSize(W, H, 1);
// the edge wall (samples/shared/city-game.js: 6 m inside the outline), each collider box drawn 4 m tall
const walls = world.charted.walls(6), wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff2a2a }), walls.length);
const m = new THREE.Matrix4();
walls.forEach((b, i) => wallMesh.setMatrixAt(i, m.compose(new THREE.Vector3((b[0] + b[2]) / 2, 2, (b[4] + b[5]) / 2), new THREE.Quaternion(), new THREE.Vector3(b[2] - b[0], 4, b[5] - b[4]))));
scene.add(wallMesh);
// the whole corner map, as the game draws it before cropping
const mm = cityMinimap({ layer: new UILayer(), world, traffic: false });
mm.panel.el.style.display = 'none';
const c = mm.map.map.canvas, s = Math.min(360 / c.width, 360 / c.height);
Object.assign(c.style, { position: 'fixed', left: '12px', top: '12px', width: `${c.width * s}px`, height: `${c.height * s}px`, border: '1px solid #fff4' });
document.body.appendChild(c);
const o = world.offset;
T.view = (x, y, z, tx, ty, tz) => {
  camera.position.set(x - o.x, y, z - o.z); camera.lookAt(tx - o.x, ty, tz - o.z); camera.updateMatrixWorld();
  for (let i = 0; i < 4; i++) { world.update(0, camera.position); renderer.render(scene, camera); }
};
T.stats = () => { const R = world.raster; return { pages: R.pages.filter(Boolean).length, of: R.pages.length, mb: +(R.bytes / 1e6).toFixed(2), walls: walls.length, starts: world.starts.map((s) => s.name), ground: world.ground }; };
T.ready = true;
