import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { asphalt, sign, contact, atmosphere } from './art.js';
import { carriageway } from './drive.js';
import { Batch, landscape } from './landscape.js';

function trafficCar(color, truck) {
  const b = new Batch(), metal = 0xaca99d, lamp = 0xff3423, tyre = 0x1c2026;
  const box = (x, y, z, w, h, d, c) => b.box({ x, y, z }, w, h, d, c);
  box(0, .56, 0, 1.91, .72, 4.66, color);
  box(0, 1.09, truck ? .19 : -.18, 1.73, truck ? 1.07 : .64, truck ? 3.55 : 2.66, 0x354454);
  box(0, truck ? 1.66 : 1.43, truck ? .19 : -.18, 1.78, .09, truck ? 3.64 : 2.7, color);
  box(0, .54, 2.35, 1.9, .11, .09, metal);
  box(0, .58, -2.34, 1.7, .34, .1, tyre);
  box(0, .64, 2.39, .53, .21, .05, 0xfff7d0);
  for (const x of [-.9, .9]) {
    box(x * .79, .79, 2.363, .44, .17, .08, lamp);
    box(x * .79, .8, -2.375, .43, .17, .11, 0xffffde);
    for (const z of [-1.48, 1.49]) box(x, .34, z, .23, .69, .72, tyre);
  }
  return b.mesh();
}

// Bake the selected trim, glass, wheels and body into one draw per
// vehicle. These are the cities' small traffic models, already on the host.
function trafficModel(root, body) {
  const pos = [], tint = [], idx = [], normal = [], p = new T.Vector3(), matrix = new T.Matrix3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    const { attributes, index } = o.geometry, start = pos.length / 3;
    const m = o.material, col = m.color.clone();
    if (m.name === 'Paint 1') col.setHex(body);
    if (/Glass/.test(m.name)) col.setHex(0x1a3346);
    if (/Brakelight|Lens Red/.test(m.name)) col.setRGB(2.9,.027,.008);
    if (/Headlight/.test(m.name)) col.setRGB(2.4,2.15,1.66);
    matrix.getNormalMatrix(o.matrixWorld);
    for (let j = 0; j < attributes.position.count; j++) {
      p.fromBufferAttribute(attributes.position, j).applyMatrix4(o.matrixWorld);
      pos.push(p.x, p.y, p.z); tint.push(col.r, col.g, col.b);
      p.fromBufferAttribute(attributes.normal, j).applyNormalMatrix(matrix);
      normal.push(p.x, p.y, p.z);
    }
    const n = index ? index.count : attributes.position.count;
    for (let j = 0; j < n; j++) idx.push(start + (index ? index.getX(j) : j));
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geo.setIndex(idx);
  return geo;
}

export function view(canvas, { trip, car, size, startHour, endHour }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power', alpha: false });
  const camera = new T.PerspectiveCamera(55, 1, .12, 1550), scene = new T.Scene();
  function resize({ width, height, ratio, reduced }) {
    // Keep a small transition framebuffer while the city's shaders compile.
    const scale = Math.min(ratio, 1.5, Math.sqrt(1280 * 720 / (width * height))) * (reduced ? .68 : 1);
    renderer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 73 : 54;
    camera.updateProjectionMatrix();
  }
  resize(size);
  const weather = atmosphere(scene, startHour || trip.from.hour, endHour || trip.to.hour);
  const lighting = { value: new T.Vector3() }, at = carriageway(trip.from.frame.lon / 19);
  const mats = { road: asphalt(lighting), through: sign(trip, false), last: sign(trip, true) };
  const update = landscape(scene, at, trip, mats);
  const model = car === 'v8-coupe' ? 'coupe' : ['coupe', 'saloon', 'pickup-crew', 'crossover'].includes(car) ? car : 'saloon';
  const paint = { saloon: 0x23497f, coupe: 0xa2221b, 'pickup-crew': 0x273649, crossover: 0x2e5143 }[model];
  const player = new T.Group(), simple = trafficCar(paint, false);
  const shade = contact();
  function shadow(root, length = 6, width = 3.2) {
    const plane = new T.Mesh(new T.PlaneGeometry(width, length), shade);
    plane.position.set(.17, .046, .24); plane.rotation.x = -Math.PI * .5; root.add(plane);
    return plane;
  }
  player.add(simple); shadow(player, model === 'pickup-crew' ? 7.5 : 6.3, 3.6); scene.add(player);
  const lamps = new Set();
  let disposed = false;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.load('/vehicles/' + model + '/hero.glb', result => {
    if (disposed) return;
    result.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.name === 'Paint 1') { m.color.setHex(paint); m.metalness = .46; m.roughness = .24; }
      if (/^Brakelight|Lens Red/.test(m.name)) { m.emissive.setHex(0xf61105); lamps.add(m); }
      if (/^Glass/.test(m.name)) { m.color.setHex(0x223841); m.roughness = .13; m.opacity = .84; }
    });
    player.remove(simple); simple.geometry.dispose(); player.add(result.scene);
  }, undefined, () => console.warn('Vehicle detail unavailable, using the traffic model.'));
  const colors = [0x963e32, 0xe6e3d3, 0x586777, 0x404957, 0x254a5f, 0xcfad72];
  const actors = [], detailed = [], pool = colors.map((hex, i) => trafficCar(hex, i === 2 || i === 5));
  const finish = new T.MeshStandardMaterial({ vertexColors: true, metalness: .24, roughness: .44 });
  // Preserve the baked light lenses on the low-detail traffic meshes.
  finish.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'if (vColor.r > 2.) outgoingLight += vColor.rgb;\n#include <opaque_fragment>');
  };
  for (const [name, ids] of [['saloon', [0, 1, 3, 4]], ['crossover', [2, 5]]]) {
    loader.load('/vehicles/' + name + '/mid.glb', result => {
      if (disposed) return;
      for (const id of ids) detailed[id] = trafficModel(result.scene, colors[id]);
    }, undefined, () => console.warn('Using the simple traffic cars.'));
  }
  // One highway frame in flight while sharing the GPU. Poll without
  // waiting to keep the road from queuing work ahead of the city.
  const gl = renderer.getContext();
  let fence;
  function pending() {
    if (!fence) return false;
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
    gl.deleteSync(fence);
    fence = null;
    return false;
  }
  function render(state) {
    const dark = weather.update(state, trip.length);
    lighting.value.set(state.x, state.s, dark);
    update(state, dark);
    for (const m of lamps) m.emissiveIntensity = state.braking ? 2.4 : .51 + .42 * dark;
    const pos = at(state.s, state.x, .025);
    player.position.set(pos.x, pos.y, pos.z);
    player.rotation.set(pos.grade, pos.h - state.lateral * .021, -state.lateral * .007, 'YXZ');
    const back = camera.aspect < 1 ? 9.1 : model === 'pickup-crew' ? 7.8 : 6.85;
    const cam = at(state.s - back, state.x * .85, (model === 'pickup-crew' ? 2.84 : 2.49) + state.speed * .006);
    const ahead = at(state.s + 25, state.x * .72, -1.26);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(ahead.x, ahead.y, ahead.z);
    weather.sky.position.copy(camera.position);
    for (const [i, car] of state.traffic.entries()) {
      const id = i % pool.length;
      if (!actors[i]) {
        const mesh = new T.Group(), body = pool[id].clone();
        mesh.add(body); scene.add(mesh);
        actors[i] = { mesh, body, contact: shadow(mesh) };
      }
      const { mesh, body, contact } = actors[i], ahead = car.s - state.s;
      mesh.visible = ahead > -9 && ahead < 440;
      if (!mesh.visible) continue;
      // At 150 m a car is under ten pixels wide at 720p. The simple
      // bodies used during loading keep the distant traffic visible
      // without submitting 14,000 triangles per car during city warm-up.
      const near = ahead < 150;
      body.geometry = near && detailed[id] || pool[id].geometry;
      body.material = near && detailed[id] ? finish : pool[id].material;
      contact.visible = near;
      const v = at(car.s, car.x, .025);
      mesh.position.set(v.x, v.y, v.z);
      mesh.rotation.set(car.opposing ? -v.grade : v.grade, v.h + (car.opposing ? Math.PI : 0), 0, 'YXZ');
    }
    renderer.render(scene, camera);
    if (!state.ready) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    return renderer.info.render;
  }
  return { render, resize, pending, dispose() {
    disposed = true;
    if (fence) gl.deleteSync(fence);
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
  } };
}
