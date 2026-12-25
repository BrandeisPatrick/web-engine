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
import { Engine } from '../core/Engine.js';
import { OrbitRig } from '../camera/OrbitRig.js';

/**
 * What shiny surfaces mirror: a photographer's light tent. Pale walls all round, so paint keeps its colour on the shaded
 * side; a wide, weak lamp overhead and a long one on each side, which draw the long lights along a car's flank. Nothing
 * bright from above: that burns white holes into sloping glass.
 */
function lightTent() {
  const s = new THREE.Scene(), g = new THREE.BoxGeometry(20, 10, 20, 1, 8, 1).translate(0, 4, 0), y = g.attributes.position, c = [];
  for (let i = 0; i < y.count; i++) { const t = (y.getY(i) + 1) / 10, l = 0.25 + 0.75 * Math.min(1, t * 2); c.push(l, l, l * 1.02); } // darker towards the floor
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [w, h, d, x, py, z, l] of [[13, 0.1, 13, 0, 8.6, 0, 1.7], [0.1, 1.5, 14, -9.6, 3.6, 0, 6], [0.1, 1.5, 14, 9.6, 3.6, 0, 6]]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(l, l, l) }));
    lamp.position.set(x, py, z); s.add(lamp);
  }
  return s;
}

/**
 * @typedef {object} StageOptions
 * @property {HTMLElement} container
 * @property {boolean} [still=false]     no movement by itself
 * @property {number} [turn=0.25]        rad/s it turns by itself
 * @property {number} [azimuth=0.7]      where the camera starts, radians around the object (0: from +Z)
 * @property {number} [elevation=0.2]    radians above the floor
 * @property {number} [fov=28]           degrees; small = like a long lens
 * @property {number} [fit=1.06]         room around the object: 1 touches the edges at some point of its turn
 * @property {number} [shadow=0.3]       how dark the shadow on the floor is, 0 none
 * @property {number} [exposure=1]        lighter or darker as a whole. The room alone: `stage.scene.environmentIntensity` (0.9);
 *   the lamp above alone: `stage.key.intensity` (2.4)
 * @property {number} [maxPixelRatio=1.75]
 */
/**
 * @typedef {object} Stage
 * @property {Engine} engine  @property {THREE.Scene} scene  @property {THREE.PerspectiveCamera} camera
 * @property {OrbitRig} rig   @property {THREE.DirectionalLight} key  @property {THREE.Object3D | null} object
 * @property {THREE.Mesh} floor  catches the shadow and is otherwise invisible. It shows the shadow of every light that casts
 *   one, also of a light at intensity 0: a lamp of your own needs `lamp.shadow.intensity = 0` while it is off
 * @property {(object: THREE.Object3D, o?: StageView) => void} show  put this object on the stage in place of the last one
 * @property {(o?: StageView) => void} view  look at it another way; without arguments the whole object again
 * @property {(on: boolean) => void} setMotion        turn by itself, or not
 * @property {() => void} dispose
 */

/**
 * @typedef {object} StageView
 * @property {number} [height]     frame the object as if it were this tall (an aerial or a thin mast need not count)
 * @property {[number, number, number]} [at]  look at this point instead of the middle (metres, the object stands at 0, 0, 0)
 * @property {number} [distance]   metres from that point, for a close-up; else as far as the whole object needs
 * @property {number} [azimuth]    radians  @property {number} [elevation]  radians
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
  renderer.toneMapping = THREE.NeutralToneMapping; // made for showing products: a yellow stays that yellow
  renderer.shadowMap.type = THREE.VSMShadowMap; // wide soft edges, as under a studio's big lamps
  canvas.style.touchAction = 'pan-y pinch-zoom'; // a vertical swipe scrolls the page, two fingers zoom it
  canvas.style.cursor = 'grab';

  const pmrem = new THREE.PMREMGenerator(renderer), room = lightTent(), env = pmrem.fromScene(room, 0.02);
  room.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); pmrem.dispose();
  scene.environment = env.texture; scene.environmentIntensity = 0.9;
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 16;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: shadow }));
  floor.receiveShadow = true; floor.visible = shadow > 0;
  scene.add(key, key.target, floor);

  const middle = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), box = new THREE.Box3(), v = new THREE.Vector3();
  let round = 1, close = 0; // the radius it sweeps as it turns; a distance the page asked for
  const rig = new OrbitRig(camera, canvas, { target: middle, azimuth, elevation, minElevation: 0.02, maxElevation: 0.45, offsetY: 0, wheel: false, pan: false, touchScroll: true, autoRotate: still ? 0 : turn });
  const frame = () => { // as far away as the whole turn of the object fits both ways
    const r = round, half = Math.tan(camera.fov * Math.PI / 360), up = size.y / 2 + r * 0.07 + r * 0.8 * Math.sin(Math.max(rig.elevation, 0.05));
    rig.distance = close || fit * Math.max(r / (half * camera.aspect), up / half) + r * 0.6;
    camera.near = Math.min(0.05, rig.distance * 0.05); camera.updateProjectionMatrix();
    rig.snap();
  };
  const sweep = (object, x, z) => { // how far it reaches from its upright axis (a corner of its box reaches further than a round thing)
    let r = 0;
    object.traverseVisible((m) => {
      const n = m.isMesh && m.geometry.attributes.position ? m.geometry.attributes.position.count : 0, step = Math.max(1, Math.floor(n / 4000));
      if (!n || m.isInstancedMesh) { if (m.isInstancedMesh) r = Math.hypot(size.x, size.z) / 2; return; }
      for (let i = 0; i < n; i += step) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); r = Math.max(r, Math.hypot(v.x - x, v.z - z)); }
    });
    return Math.min(r, Math.hypot(size.x, size.z) / 2) || 1;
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
    engine, scene, camera, rig, key, floor, object: null,
    show(object, o = {}) {
      if (!object || !object.isObject3D) throw new Error('stage.show: needs a three.js Object3D');
      if (stage.object) scene.remove(stage.object);
      stage.object = object;
      object.updateMatrixWorld(true);
      box.setFromObject(object, true);
      if (box.isEmpty()) throw new Error('stage.show: the object has no visible geometry');
      box.getSize(size); if (o.height > 0) size.y = o.height;
      round = sweep(object, (box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
      object.position.x -= (box.min.x + box.max.x) / 2; object.position.z -= (box.min.z + box.max.z) / 2; object.position.y -= box.min.y;
      scene.add(object);
      const r = size.length() / 2, s = key.shadow.camera;
      key.position.set(r * 0.5, r * 3, r * 0.7); key.target.position.set(0, size.y / 2, 0);
      s.left = s.bottom = -r * 1.3; s.right = s.top = r * 1.3; s.near = r * 0.1; s.far = r * 6; s.updateProjectionMatrix();
      key.shadow.bias = -0.0002 * r; key.shadow.normalBias = 0.012 * r; // with the object: a cup needs its contact shadow too
      floor.scale.setScalar(r * 8);
      stage.view(o);
    },
    view({ at, distance = 0, azimuth: az, elevation: el } = {}) {
      if (at) middle.fromArray(at); else middle.set(0, size.y / 2 - round * 0.07, 0); // a little low: the shadow needs room too
      close = distance;
      if (az !== undefined) rig.azimuth = az;
      if (el !== undefined) rig.elevation = el;
      frame();
      if (!engine._running && engine.frameCount) engine.tick(0);
    },
    setMotion(on) { rig.autoRotate = on ? turn : 0; },
    dispose() { container.removeEventListener('keydown', onKey); rig.dispose(); env.dispose(); engine.dispose(); },
  };
  return stage;
}
