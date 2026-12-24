// Dev-only (not in the build; /dev/plants.html): a species set's trees and planting (world/Vegetation.js) in a row on a
// lawn, in daylight, with nothing else to load: seconds instead of a city's minutes.
// URL: ?set=north|subtropical|southeast &sheet=<its picture, a path under samples/public> (default nyc/plants/sheet.webp) &t=hours &w=&h= &hero=0 (the far level only) &gap=m between trees
// window.__plants = { ready, trees: [species in order], view(pos, target, fov), stats() }
import * as THREE from 'three';
import { Atmosphere } from '@vibe/engine/render';
import { buildTreeMeshes, applyFoliageLightingTo, LawnBlades, getVegModels } from '@vibe/engine/world';

const q = new URLSearchParams(location.search), set = q.get('set') || 'north', gap = +(q.get('gap') || 14);
const W = +(q.get('w') || innerWidth), H = +(q.get('h') || innerHeight);
const names = Object.entries(getVegModels(set)).filter(([, m]) => m.trunkR > 0).map(([k]) => k); // (the set's trees, in order)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 3000);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x5b6b38, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const leaves = new Image(); leaves.src = import.meta.env.BASE_URL + (q.get('sheet') || 'nyc/plants/sheet.webp'); await leaves.decode();
// a rule per tree: its "road" is its species
const at = names.map((s, i) => ({ x: (i - (names.length - 1) / 2) * gap, z: 0, s: 1, hue: (i * 0.37) % 1, kind: 'street', ctx: { road: s } }));
const planting = [];
for (let i = 0; i < 12; i++) planting.push([-9 + i * 1.2, 7, 'hedge', 1, 0, 0, 0.95]);
for (let i = 0; i < 10; i++) planting.push([8 + i * 1.1, 7 + (i % 2) * 0.5, 'clump', 0.9 + (i % 3) * 0.15, i * 1.7, i % 2]);
for (let i = 0; i < 12; i++) planting.push([-24 + i * 1.0, 7 + (i % 3) * 0.4, 'tuft', 1, i * 2.1, 0]);
const trees = buildTreeMeshes(at, { species: set, leaves, hero: q.get('hero') !== '0', planting, rules: names.map((s) => ({ road: (n) => n === s, species: s, share: 1 })), seed: 5 });
scene.add(trees.group); applyFoliageLightingTo(trees.group, true);
const blades = new LawnBlades({ kindAt: (x) => (x > 20 ? 2 : 1), heightAt: () => 0 });
scene.add(blades.mesh);
const atmo = new Atmosphere({ scene, renderer, camera, timeOfDay: +(q.get('t') || 15.5), shadows: { cascades: 1, single: 60, singleMapSize: 2048 } });
const T = window.__plants = { ready: false, trees: names, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, near: trees.nearCounts, ...trees.stats }) };
T.view = (pos, target, fov = 60) => {
  camera.position.set(...pos); camera.fov = fov; camera.lookAt(...target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  for (let i = 0; i < 3; i++) { trees.update(0, camera.position, atmo.darkness, 3); blades.update(camera.position, 3, 1e9); atmo.update(camera.position, 1 / 60); renderer.render(scene, camera); }
};
T.view([0, 1.7, 30], [0, 5, 0]);
T.ready = true;
