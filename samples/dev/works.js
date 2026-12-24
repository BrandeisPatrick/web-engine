// Dev-only (not in the build; /dev/works.html): the works kit (samples/public/works/, made by tools/blender/works/) laid
// out in rows, or the scenes of world/StreetLife.js set up on a flat street, in the engine's afternoon light with its
// post-processing: what a change to a piece or a scene looks like, in seconds.
// URL: ?only=name,name (these pieces) &family=machines &far (the far level) &lite (the phones' file) &scene=<kind> (a scene
//      of StreetLifeScenes.js) &t=hours &w=&h= (canvas, CSS px)
// window.__works = { ready, view([x, y, z], [x, y, z], frames), run(seconds), places: { name: [x, z, radius] }, counts() }
import * as THREE from 'three';
import { Atmosphere, PostFX } from '@vibe/engine/render';
import { loadWorksKit, WorksBatch, demoLife } from '@vibe/engine/world';

const q = new URLSearchParams(location.search), W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 3200);
const T = window.__works = { ready: false, places: {} };
const kit = await loadWorksKit(`${import.meta.env.BASE_URL}works/`, { lite: q.has('lite') });
const ground = new THREE.Mesh(new THREE.BoxGeometry(600, 1, 600), new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.95 }));
ground.position.y = -0.5; ground.receiveShadow = true; scene.add(ground);
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: +(q.get('t') || 15.5), cloudStyle: 'cumulus', lowSunEnv: true, maxCasterHeight: 120, shadows: { cascades: 2, kernel: 'fast', nearMapSize: 2048 } });
let life = null, batch;
if (q.has('scene')) {
  life = demoLife(q.get('scene'), { kit, renderer, camera, atmo, seed: +(q.get('seed') || 1), city: q.get('city') || 'chicago' });
  batch = life.batch; scene.add(life.group);
  life.update(0, new THREE.Vector3(0, 2, 0));
} else {
  batch = new WorksBatch(kit, { near: q.has('far') ? 0.001 : 4 }); scene.add(batch.group);
  const only = q.get('only') && q.get('only').split(','), m = new THREE.Matrix4();
  let x = 0, z = 0, row = 0;
  for (const P of Object.values(kit.pieces)) {
    if (only ? !only.includes(P.name) : q.get('family') && P.meta.family !== q.get('family')) continue;
    const a = P.meta.min, b = P.meta.max, w = b[0] - a[0], d = b[2] - a[2];
    if (x + w > 46 && x > 0) { x = 0; z += row + 2.5; row = 0; }
    batch.add(P.name, m.makeTranslation(x - a[0], Math.max(0, -a[1]), z - a[2]), { color: 0xf2f0ea });
    T.places[P.name] = [x + w / 2, z + d / 2, P.r];
    x += w + 1.5; row = Math.max(row, d);
  }
}
const postfx = new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa', ao: { radius: 1.2, thickness: 1.2, samples: 6 }, look: { aoLit: 0.75, aoTint: [0, 0.02, 0.05] } });
postfx.aoPass.enabled = postfx.bloomPass.enabled = true;
postfx.setTimeOfDay(atmo.darkness);
const frame = (dt) => { if (life) life.update(dt, camera.position, atmo.darkness); else batch.update(dt, camera.position, Math.min(1, atmo.darkness * 2)); atmo.update(camera.position, dt); postfx.render(dt); };
T.view = (pos, at, frames = 12) => { camera.position.set(...pos); camera.lookAt(...at); camera.updateMatrixWorld(); for (let i = 0; i < frames; i++) frame(1 / 60); };
T.run = (s) => { for (let t = 0; t < s; t += 0.05) if (life) life.update(0.05, camera.position, atmo.darkness); };
T.counts = () => ({ ...(life || batch).counts(), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
T.view([20, 12, -30], [20, 1, 8], 2);
T.life = life; T.batch = batch;
T.ready = true;
