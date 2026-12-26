// A place instead of an object: the engine's sky, a country road and the car driving down it, seen from alongside.
// The same parts as the driving template, without the game.
import * as THREE from 'three';
import { Engine, resolveQuality } from '@vibe/engine/core';
import { Atmosphere, PostFX, applyPatches, loadTextureManifest, loadTextureSet } from '@vibe/engine/render';
import { countryRoad, createCarVisual, groundCover, loadGravel, loadParkKit, loadPlantSheet, loadVehicleModel, LawnBlades } from '@vibe/engine/world';

const BASE = import.meta.env.BASE_URL, FIELD = [1.4, 1.05, 0.8]; // the meadow: this times the engine's lawn green

export default async function ({ container, still }) {
  const { tier, settings: S } = resolveQuality(), fine = tier !== 'mobile'; // a phone draws fewer leaves and no blades of grass
  const [sheet, kit, gravel] = await Promise.all([
    loadPlantSheet(`${BASE}nyc/plants/sheet.webp`), loadParkKit(`${BASE}park/kit.glb`), loadGravel(`${BASE}park/`),
    loadVehicleModel('crossover', { base: `${BASE}vehicles/`, player: fine, hero: !fine }),
  ]);
  const engine = new Engine({ container, overlay: false, fov: 42, exposure: 1.15, renderer: { antialias: false }, ...S.engine });
  const { scene, camera, renderer } = engine;
  const atmosphere = new Atmosphere({ scene, renderer, camera, timeOfDay: 'golden', shadows: S.shadows, cloudStyle: 'lit', lowSunEnv: true, streetShade: 0.4 });
  atmosphere.fogParams.haze = 0.002; // the far trees fade into the haze
  const field = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x59663f, roughness: 1 }));
  field.receiveShadow = true;
  const place = countryRoad({ from: 100, to: -900, kit, fine, plants: { sheet, hero: fine, camera } });
  applyPatches(field.material, [groundCover({ paths: place.paths, lawn: FIELD, gravel })]);
  const blades = fine ? new LawnBlades({ kindAt: place.grassAt, heightAt: () => 0, radius: 18, stripes: 0, tall: 1.6, tint: FIELD }) : null;
  const texBase = `${BASE}nyc/textures/`, asphalt = await loadTextureSet('asphalt_02', { renderer, base: texBase, manifest: await loadTextureManifest(texBase) });
  for (const { mesh, w, l } of place.surfaces) { // the road and its lay-by in real asphalt, sized in metres
    const [map, normalMap, roughnessMap] = [asphalt.map, asphalt.normalMap, asphalt.roughnessMap].map((t) => { const c = t.clone(); c.repeat.set(w / asphalt.size, l / asphalt.size); return c; });
    Object.assign(mesh.material, { map, normalMap, roughnessMap, color: new THREE.Color(0xbdb9b0) });
  }
  const car = createCarVisual('crossover', { color: '#b3261e' });
  scene.add(field, place.group, car.root);
  if (blades) scene.add(blades.mesh);

  // haze, soft edges and glow (render/PostFX.js), as strong as the device can take
  const postfx = new PostFX(renderer, scene, camera, { atmosphere, width: engine.size.width, height: engine.size.height, pixelRatio: engine.pixelRatio, ...S.postfx });
  postfx.aoPass.enabled = S.passes.ao; postfx.bloomPass.enabled = S.passes.bloom;
  postfx.track(car.root);
  engine.renderFn = (sc, cam, dt) => postfx.render(dt);
  engine.onResize = (w, h, pr) => postfx.setSize(w, h, pr);

  const V = 12, LAP = 700, wheel = car.spec.wheelRadius, look = new THREE.Vector3(); // m/s, metres before it starts again
  let at = 230, moving = !still;
  engine.addSystem({
    update(dt) {
      if (moving) at = (at + V * dt) % LAP;
      car.root.position.set(1.75, 0, 40 - at);
      car.update(dt, null, { darkness: atmosphere.darkness });
      for (const s of car.spinners) s.rotation.x = -at / wheel;
      const sway = Math.sin(at * 0.012); // the camera drifts from beside the car to ahead of it and back
      camera.position.set(-1.9 - 0.8 * sway, 0.75 + 0.2 * sway, car.root.position.z - 4.7 - 1.2 * sway);
      camera.lookAt(look.set(0.9, 1.35, car.root.position.z));
      atmosphere.update(camera.position, dt);
      place.update(dt, camera.position, atmosphere.darkness);
      blades?.update(camera.position, engine.time);
    },
  }, 'road');
  return { engine, setMotion(on) { moving = on; }, setPaint: (color) => car.setColor(color), dispose() { postfx.dispose(); engine.dispose(); } };
}
