// A place instead of an object: the engine's sky, a country road and the car driving down it, seen from alongside.
// The same parts as samples/starter-drive, without the game.
import * as THREE from 'three';
import { Engine } from '@vibe/engine/core';
import { Atmosphere, applyPatches } from '@vibe/engine/render';
import { countryRoad, createCarVisual, groundCover } from '@vibe/engine/world';

export default function ({ container, still }) {
  const engine = new Engine({ container, overlay: false, maxPixelRatio: 1.5, fov: 42, frameRate: 30 });
  const { scene, camera, renderer } = engine;
  const atmosphere = new Atmosphere({ scene, renderer, camera, timeOfDay: 'golden', cloudStyle: 'lit', lowSunEnv: true });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x59663f, roughness: 1 }));
  field.receiveShadow = true;
  const place = countryRoad({ from: 100, to: -900 });
  applyPatches(field.material, [groundCover({ paths: place.paths })]);
  for (const { mesh } of place.surfaces) mesh.material.color.set(0x86827c);
  const car = createCarVisual('hatchback', { color: '#b3261e' });
  scene.add(field, place.group, car.root);

  const V = 14, LAP = 700, wheel = car.spec.wheelRadius, look = new THREE.Vector3(); // m/s, metres before it starts again
  let at = 20, moving = !still;
  engine.addSystem({
    update(dt) {
      if (moving) at = (at + V * dt) % LAP;
      car.root.position.set(1.75, 0, 40 - at);
      car.update(dt, null, { darkness: atmosphere.darkness });
      for (const s of car.spinners) s.rotation.x = -at / wheel;
      const sway = Math.sin(at * 0.012); // the camera drifts from beside the car to ahead of it and back
      camera.position.set(-3.1 - 0.9 * sway, 0.95 + 0.2 * sway, car.root.position.z - 5.2 - 1.6 * sway);
      camera.lookAt(look.set(1.1, 0.95, car.root.position.z + 0.4));
      atmosphere.update(camera.position, dt);
      place.update(dt, camera.position, atmosphere.darkness);
    },
  }, 'road');
  return { engine, setMotion(on) { moving = on; } };
}
