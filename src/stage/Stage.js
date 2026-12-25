// createStage: one object, lit like in a studio, over the page's own background, turned by dragging or the arrow keys.
//
//   // scene.js, for embedScene (web)
//   import { createStage } from '@vibe/engine/stage';
//   export default async function ({ container, still }) {
//     const stage = createStage({ container, still, turn: 0.25 });
//     stage.show(myObject);                 // any Object3D: stands on the floor, centred and framed
//     return stage;                         // { engine, setMotion, ... } is what embedScene wants
//   }
//
// The canvas is transparent: the page's background shows, and only the object and its shadow are drawn. The frame fits
// the object into any shape of container and follows a resize. Dragging sideways turns it; a vertical swipe still
// scrolls the page, and so does the wheel (a page must not get stuck on its picture). With `still` (reduced motion) it
// does not turn by itself.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Engine } from '../core/Engine.js';
import { OrbitRig } from '../camera/OrbitRig.js';

/**
 * @typedef {object} StageOptions
 * @property {HTMLElement} container
 * @property {boolean} [still=false]     no movement by itself
 * @property {number} [turn=0.25]        rad/s it turns by itself
 * @property {number} [azimuth=0.7]      where the camera starts, radians around the object (0: from +Z)
 * @property {number} [elevation=0.2]    radians above the floor
 * @property {number} [fov=28]           degrees; small = like a long lens
 * @property {number} [fit=1.06]         room around the object: 1 touches the edges
 * @property {number} [shadow=0.3]       how dark the shadow on the floor is, 0 none
 * @property {number} [exposure=1]
 * @property {number} [maxPixelRatio=1.75]
 */
/**
 * @typedef {object} Stage
 * @property {Engine} engine  @property {THREE.Scene} scene  @property {THREE.PerspectiveCamera} camera
 * @property {OrbitRig} rig   @property {THREE.DirectionalLight} key  @property {THREE.Object3D | null} object
 * @property {(object: THREE.Object3D, o?: { height?: number }) => void} show  put this object on the stage in place of
 *   the last one; height: frame it as if it were this tall (an aerial or a thin mast need not count)
 * @property {(on: boolean) => void} setMotion        turn by itself, or not
 * @property {() => void} dispose
 */

/**
 * @param {StageOptions} o
 * @returns {Stage}
 */
export function createStage(o) {
  const { container, still = false, turn = 0.25, azimuth = 0.7, elevation = 0.2, fov = 28, fit = 1.06, shadow = 0.3, exposure = 1, maxPixelRatio = 1.75 } = o || /** @type {any} */ ({});
  if (!container) throw new Error('createStage: `container` is missing (embedScene passes it to your scene function)');
  const engine = new Engine({ container, fov, near: 0.05, far: 500, exposure, maxPixelRatio, overlay: false, renderer: { alpha: true } });
  const { scene, camera, renderer } = engine, canvas = renderer.domElement;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.type = THREE.VSMShadowMap; // wide soft edges, as under a studio's big lamps
  canvas.style.touchAction = 'pan-y'; // a vertical swipe scrolls the page

  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.03);
  room.dispose(); pmrem.dispose();
  scene.environment = env.texture; scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 16; key.shadow.normalBias = 0.03;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: shadow }));
  floor.receiveShadow = true; floor.visible = shadow > 0;
  scene.add(key, key.target, floor);

  const middle = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), box = new THREE.Box3();
  const rig = new OrbitRig(camera, canvas, { target: middle, azimuth, elevation, minElevation: 0.02, maxElevation: 1.2, offsetY: 0, wheel: false, pan: false, autoRotate: still ? 0 : turn });
  const frame = () => { // as far away as the whole turn of the object fits both ways
    const r = Math.hypot(size.x, size.z) / 2, half = Math.tan(camera.fov * Math.PI / 360), up = size.y / 2 + r * 0.8 * Math.sin(Math.max(rig.elevation, 0.05));
    rig.distance = fit * Math.max(r / (half * camera.aspect), up / half) + r * 0.6;
    rig.snap();
  };
  engine.onResize = frame;
  // arrow keys turn it, once the picture has the focus
  const onKey = (e) => {
    const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!k) return;
    e.preventDefault(); rig.rotate(k[0], k[1]);
    if (!engine._running) { rig.snap(); engine.tick(0); }
  };
  container.tabIndex = 0;
  container.addEventListener('keydown', onKey);
  canvas.addEventListener('pointermove', () => { if (!engine._running && rig.dragging) { rig.snap(); engine.tick(0); } });
  engine.addSystem({ lateUpdate: (dt) => rig.update(dt) }, 'stage');

  /** @type {Stage} */
  const stage = {
    engine, scene, camera, rig, key, object: null,
    show(object, { height } = {}) {
      if (!object || !object.isObject3D) throw new Error('stage.show: needs a three.js Object3D');
      if (stage.object) scene.remove(stage.object);
      stage.object = object;
      object.updateMatrixWorld(true);
      box.setFromObject(object, true);
      if (box.isEmpty()) throw new Error('stage.show: the object has no visible geometry');
      box.getSize(size); if (height > 0) size.y = height;
      object.position.x -= (box.min.x + box.max.x) / 2; object.position.z -= (box.min.z + box.max.z) / 2; object.position.y -= box.min.y;
      scene.add(object);
      middle.set(0, size.y / 2, 0);
      const r = size.length() / 2, s = key.shadow.camera;
      key.position.set(r * 0.5, r * 3, r * 0.7); key.target.position.copy(middle);
      s.left = s.bottom = -r * 1.3; s.right = s.top = r * 1.3; s.near = r * 0.1; s.far = r * 6; s.updateProjectionMatrix();
      key.shadow.bias = -0.0002 * r;
      floor.scale.setScalar(r * 8);
      frame();
    },
    setMotion(on) { rig.autoRotate = on ? turn : 0; },
    dispose() { container.removeEventListener('keydown', onKey); rig.dispose(); env.dispose(); engine.dispose(); },
  };
  return stage;
}
