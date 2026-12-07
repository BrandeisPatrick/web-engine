// Dev-only (not in the build; /dev/wall-kit.html): the retaining-wall kit (samples/public/roadside/wall-kit.glb, made
// by tools/blender/roadside/wall_kit.py) placed by the cities' rules (world/WallKit.js, as on Atlanta's cuttings) on a
// 120 m wall 6 m tall beside a concrete road, in Atlanta's light (samples/atlanta-drive/dress.js) with the engine's
// post-processing and TAA. The views' frame, as the kit's: the wall runs along -Z from z = 0, its face is the plane
// x = 0 looking +X, the road is y = 0.
// URL: ?side=shade|sun (the face looks away from the low sun, or into it) &t=hours &w=&h= (canvas, CSS px)
// window.__wall = { ready, view(pos, at) (each [metres off the face, up, along the wall]), drive(pos, at, kmh, frames, from) }
import * as THREE from 'three';
import { Atmosphere, PostFX } from '@vibe/engine/render';
import { Walls, loadWallKit } from '@vibe/engine/world';
import { ATL_TIME, atlantaWorld, atlantaPostFX } from '../atlanta-drive/dress.js';

const q = new URLSearchParams(location.search);
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, W / H, 0.1, 3200); // the city demos' camera
const T = window.__wall = { ready: false };

// ------------------------------------------------------------------ the wall: world/WallKit.js's rules on one straight run
// (a carriageway at its foot along the whole of it, a street behind the top of its second half: a parapet there, the
// fence on the first); the sun side turns it round, its face looking -X into the low sun
const LEN = 120, TALL = 6, flip = q.get('side') === 'sun' ? -1 : 1;
const wall = new THREE.Group(); // the kit's frame (the backing boxes, the views' coordinates) in the world
if (flip < 0) { wall.rotation.y = Math.PI; wall.position.z = -LEN; }
const along = (z) => (flip > 0 ? -z : z + LEN); // world z -> metres along the wall
const run = Array.from({ length: LEN / 8 + 1 }, (_, i) => [0, flip > 0 ? -i * 8 : -LEN + i * 8, 0, TALL, flip, 0]);
const walls = new Walls({ kit: await loadWallKit(`${import.meta.env.BASE_URL}roadside/`), runs: [run], heights: () => [0, TALL],
  at: { barrier: () => true, street: (x, z) => along(z) > LEN / 2, deck: () => false, mouth: () => false } });
scene.add(walls.group);
const solid = (x0, x1, y0, y1, color, len = LEN + 200) => { // plain boxes along the wall: what it holds back, the road, the ground
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, len), new THREE.MeshStandardMaterial({ color, roughness: 0.92 }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -LEN / 2);
  m.castShadow = m.receiveShadow = true;
  return m;
};
wall.add(solid(-60, -0.002, -1, TALL + 0.2, 0x6f6e68, LEN), solid(0, 16, -1, 0, 0x8a8883), solid(16, 400, -1, -0.02, 0x4b4f3a)); // the street's top is inside the coping
scene.add(wall);
wall.updateMatrixWorld(true);

// ------------------------------------------------------------------ Atlanta's light and post-processing (the desktop tier's)
const S = { shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048 }, atl: { casterHeight: 320 } };
const atmo = new Atmosphere({ ...(await atlantaWorld({ camera, S })).atmosphere, scene, renderer, timeOfDay: q.has('t') ? +q.get('t') : ATL_TIME });
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa', ...atlantaPostFX() });
postfx.aoPass.enabled = postfx.bloomPass.enabled = true;
postfx.setTimeOfDay(atmo.darkness);

const at = (p) => wall.localToWorld(new THREE.Vector3(p[0], p[1], -p[2]));
const frame = (dt) => { walls.update(dt, camera.position, atmo.darkness); atmo.update(camera.position, dt); postfx.render(dt); };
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
T.stats = () => ({ pieces: walls.counts.pieces, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sun: atmo.sunDir.toArray().map((v) => +v.toFixed(3)) });
T.view([8, 1.2, 4], [1.5, 2.6, 60]); // a driver's eye, for whoever opens the page
T.ready = true;
