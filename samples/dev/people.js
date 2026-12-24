// Dev-only (not in the build; /dev/people.html): the people kit (samples/public/people/, made by tools/blender/people/)
// drawn by world/People.js in the engine's light with its post-processing: a crowd dressed by chance, one level at a time, or
// the clips side by side.
// URL: ?place=chicago (dressPerson's place) &n=24 &seed=1 &level=0..3 (all at that level; none: by distance) &clip=walk (all play it)
//      &clips (one person per clip) &worker &dog &lite (the phones' file) &t=hours &nofx &w=&h= (canvas, CSS px)
// window.__people = { ready, view([x, y, z], [x, y, z], fov), step(seconds), crowd, kit }: the people stand in rows of eight, 1.1 m apart, facing +Z.
import * as THREE from 'three';
import { Atmosphere, PostFX } from '@vibe/engine/render';
import { loadPeople, PeopleCrowd, dressPerson } from '@vibe/engine/world';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const W = num('w', innerWidth), H = num('h', innerHeight);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(1); renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 3200);
const T = window.__people = { ready: false };
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.95 }));
ground.receiveShadow = true; scene.add(ground);

const kit = await loadPeople(`${import.meta.env.BASE_URL}people/`, { lite: q.has('lite') });
const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const level = q.has('level') ? num('level', 0) : -1, lod = level < 0 ? undefined : [0, 1, 2, 3].map((l) => (l < level ? 0 : 1e9));
const crowd = new PeopleCrowd(kit, { max: 200, nearMax: 200, shadowFar: 200, ...(lod && { lod }) });
scene.add(crowd.mesh);
const rnd = rand(num('seed', 1)), clips = Object.keys(kit.clips), n = q.has('clips') ? clips.length : num('n', 24);
for (let i = 0; i < n; i++) {
  const clip = q.has('clips') ? clips[i] : q.get('clip') || null, dog = /^dog/.test(clip || '') || q.has('dog');
  const look = dressPerson(rnd, { place: q.get('place') || 'atlanta', hour: num('t', 14), parts: kit.parts, worker: q.has('worker') });
  if (dog) look.parts = ['dog'];
  if (/umbrella/.test(clip || '') && !look.parts.includes('umbrella')) look.parts.push('umbrella');
  if (/phone/.test(clip || '')) look.parts.push('phone');
  if (/push/.test(clip || '')) look.parts.push('stroller');
  crowd.add({ look, x: ((i % 8) - 3.5) * 1.1, z: -Math.floor(i / 8) * 1.9, heading: Math.PI, clip: clip || (dog ? 'dog_stand' : i % 3 ? 'idle' : look.gait) });
}
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: num('t', 14), cloudStyle: 'cumulus', maxCasterHeight: 20, shadows: { cascades: 2, near: 14 } });
const postfx = q.has('nofx') ? null : new PostFX(renderer, scene, camera, { atmosphere: atmo, width: W, height: H, pixelRatio: 1, gbuffer: true, aa: 'taa', taa: { ao: true }, ao: { samples: 10 } });
if (postfx) { postfx.aoPass.enabled = postfx.bloomPass.enabled = true; postfx.setTimeOfDay(atmo.darkness); }
const frame = (dt) => { atmo.update(camera.position, dt); crowd.update(dt, camera.position); if (postfx) postfx.render(dt); else renderer.render(scene, camera); };
T.crowd = crowd; T.kit = kit; T.renderer = renderer;
T.view = (from, to, fov = 30) => { camera.position.set(...from); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...to); camera.updateMatrixWorld(); if (postfx) postfx.history?.reset(); for (let k = 0; k < (postfx ? 8 : 1); k++) frame(0); return { calls: renderer.info.render.calls, ...crowd.stats }; };
T.step = (s) => { for (let t = 0; t < s; t += 1 / 30) crowd.update(1 / 30, camera.position); };
crowd.update(1, camera.position);
T.view([0, 1.6, 9], [0, 0.95, 0]);
T.ready = true;
if (!navigator.webdriver) { let last = performance.now(); renderer.setAnimationLoop((now) => { frame(Math.min(0.05, (now - last) / 1000)); last = now; }); }
