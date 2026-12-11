// Cached shadow maps (render/ShadowCache.js, Atmosphere shadows.cache), headless: a stand-in for three's shadow
// renderer records which casters each pass draws and the copy from the cache. Run: node test/shadow-cache.mjs. Checks
//   - the first render draws the static casters into the cache (the moving ones left out) and every frame draws only
//     the moving casters into the map, after copying the cache's window at the box's texel offset;
//   - the camera moving within the margin keeps the cache (the copy offset follows the box in whole texels, the depth
//     origin stays); past the margin: a 'box' rebuild;
//   - the sun turning less than sunAngle keeps the cache and the cascade keeps the cache's direction; more: 'sun';
//   - invalidate(reason, box) rebuilds only a cache whose volume the box touches; a streamed tile freed by MapWorld
//     ('tiles') leaves the next cache without its casters;
//   - under 'fast', the packed colour is copied too while a receiver in the cache's volume reads it (no kernel define);
//   - Engine.warmUp's stand-ins (another children array) and back: 'first' each; enabled = false: one pass with every
//     caster, as three alone; back on: 'first'.
// The pictures and the milliseconds are measured in the browser (docs/CHECKS.md, ENGINE.md "Shadows").
import * as THREE from 'three';

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`);
  return ok;
}

const { Atmosphere } = await import('../src/render/Atmosphere.js');
const { ShadowCache, movingCaster } = await import('../src/render/ShadowCache.js');
const { MapWorld } = await import('../src/world/MapWorld.js');

// three's WebGLShadowMap.render as far as the cache relies on it: per light (autoUpdate / needsUpdate), a map, bind +
// clear, updateMatrices, then the casters that pass the MAIN camera's layer test and castShadow
const passes = [], blits = [];
const sm = {
  enabled: true, autoUpdate: true, needsUpdate: false, type: THREE.PCFShadowMap,
  render(lights, scene, camera) {
    if (!this.enabled || (!this.autoUpdate && !this.needsUpdate) || !lights.length) return;
    for (const l of lights) {
      const s = l.shadow;
      if (!s.autoUpdate && !s.needsUpdate) continue;
      if (!s.map) s.map = new THREE.WebGLRenderTarget(s.mapSize.x, s.mapSize.y);
      const pass = { light: l, map: s.map, drawn: [] };
      passes.push(pass);
      s.updateMatrices(l);
      scene.traverse((o) => { if (o.isMesh && o.castShadow && o.layers.test(camera.layers)) pass.drawn.push(o.name); });
      s.needsUpdate = false;
    }
    this.needsUpdate = false;
  },
};
const gl = {
  READ_FRAMEBUFFER: 0x8ca8, COLOR_BUFFER_BIT: 0x4000, DEPTH_BUFFER_BIT: 0x100, NEAREST: 0x2600,
  blitFramebuffer: (...a) => blits.push(a),
};
const fbs = new WeakMap();
const renderer = {
  shadowMap: sm, capabilities: { maxTextureSize: 16384 }, getContext: () => gl,
  state: { bindFramebuffer() {}, buffers: { depth: { setMask() {} }, color: { setMask() {} } } },
  properties: { get: (o) => { if (!fbs.has(o)) fbs.set(o, { __webglFramebuffer: {} }); return fbs.get(o); } },
};

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const atmo = new Atmosphere({ scene, renderer: null, camera, shadows: { cascades: 1, single: 100, singleMapSize: 1024 }, timeOfDay: 'golden' });
atmo.shadowCache = new ShadowCache(renderer, { margin: 0.2, sunAngle: 0.25 }); // Atmosphere makes it when it has a renderer
atmo.shadowCache.add(atmo.sun);
const cache = atmo.shadowCache, sun = atmo.sun;
const box = (name, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 20, 4)); m.name = name; m.castShadow = true; m.position.set(x, 10, z); scene.add(m); return m; };
const house = box('house', 10, 10), tower = box('tower', -30, 5);
const car = movingCaster(box('car', 0, 0));
const texel = (2 * 100) / 1024, k = Math.round((0.2 * 1024) / 2);
const pos = new THREE.Vector3();
let mark = 0;
const frame = (x, z) => {
  pos.set(x, 2, z); camera.position.copy(pos); camera.lookAt(x, 2, z - 10); camera.updateMatrixWorld();
  atmo.update(pos, 0);
  scene.updateMatrixWorld();
  mark = passes.length;
  sm.render([sun], scene, camera);
  return passes.slice(mark);
};
const rebuilds = () => ({ ...cache.rebuilds });
const sameReb = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- first frame
let p = frame(0, 0);
check('first frame: static pass into the cache, then the moving pass into the map', p.length === 2 && p[0].map !== sun.shadow.map && p[1].map === sun.shadow.map, `${p.length} passes`);
check('static pass: the static casters, not the moving one', p[0].drawn.includes('house') && p[0].drawn.includes('tower') && !p[0].drawn.includes('car'), p[0].drawn.join(','));
check('moving pass: only the moving caster', p[1].drawn.join(',') === 'car', p[1].drawn.join(','));
check('the moving caster casts again after the static pass', car.castShadow === true);
check('cache is the map plus the margin on each side', p[0].map.width === 1024 + 2 * k && p[0].map.height === 1024 + 2 * k, `${p[0].map.width} vs ${1024 + 2 * k}`);
let b = blits.at(-1);
check('copy: the cache window at (k, k), depth only for the fast kernel? (colour: pcf)', b[0] === k && b[1] === k && b[4] === 0 && b[6] === 1024 && b[8] === (gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT), b.slice(0, 9).join(','));
check('rebuilds: first', sameReb(rebuilds(), { first: 1 }), JSON.stringify(rebuilds()));
cache.colour = false; // 'fast'
frame(0, 0);
b = blits.at(-1);
check("kernel change: a 'size' rebuild; 'fast' copies the depth only", cache.rebuilds.size === 1 && b[8] === gl.DEPTH_BUFFER_BIT && p[0].map !== passes.at(-2).map, JSON.stringify(rebuilds()));
// under 'fast', a receiver whose material still samples the packed colour (no kernel define) needs the colour copied
const lawn = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial());
lawn.receiveShadow = true; scene.add(lawn);
const copied = () => { cache.invalidate('receiver'); scene.updateMatrixWorld(); frame(0, 0); return blits.at(-1)[8]; };
check("'fast' with a receiver in the volume that reads the packed colour: colour and depth copied", copied() === (gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT));
lawn.material.defines = { ENGINE_SHADOW_FAST: '' };
check("the receiver on the 'fast' kernel: depth only again", copied() === gl.DEPTH_BUFFER_BIT);
delete lawn.material.defines; lawn.position.set(5000, 0, 5000);
check('a colour-reading receiver outside the volume: depth only', copied() === gl.DEPTH_BUFFER_BIT);
scene.remove(lawn);

// ---------------------------------------------------------------- the camera moves within the margin
const before = rebuilds();
const sc = sun.shadow.camera;
sc.updateMatrixWorld();
const z0 = new THREE.Vector3().setFromMatrixPosition(sun.matrixWorld).dot(new THREE.Vector3(0, 0, -1).applyQuaternion(sc.quaternion));
const axes = () => { const e = sc.matrixWorld.elements; return { x: new THREE.Vector3(e[0], e[1], e[2]), y: new THREE.Vector3(e[4], e[5], e[6]), z: new THREE.Vector3(-e[8], -e[9], -e[10]), p: new THREE.Vector3(e[12], e[13], e[14]) }; };
const a0 = axes();
let worst = 0, okOff = true;
for (let i = 1; i <= 8; i++) {
  p = frame(i * 1.5, -i * 0.7);
  b = blits.at(-1);
  const a = axes(), d = a.p.clone().sub(a0.p);
  const ox = d.dot(a0.x) / texel, oy = d.dot(a0.y) / texel;
  if (Math.abs(b[0] - k - ox) > 1e-6 || Math.abs(b[1] - k - oy) > 1e-6) okOff = false;
  worst = Math.max(worst, Math.abs(d.dot(a0.z)));
  if (p.length !== 1) okOff = false;
}
check('12 m of driving inside the margin: no rebuild, one (moving) pass a frame', sameReb(rebuilds(), before) && okOff, JSON.stringify(rebuilds()));
check('the copy offset is the box offset in whole texels, the depth origin kept', okOff && worst < 1e-6, `depth drift ${worst.toExponential(1)} m`);
check('the light direction stays the cache\'s', Math.abs(axes().z.dot(a0.z) - 1) < 1e-12);
const X = 25 * a0.x.x, Z = 25 * a0.x.z; // 25 m across the light (its right axis is level)
frame(X, Z);
check("past the margin (0.2 x 100 m across the light): a 'box' rebuild", cache.rebuilds.box === 1, JSON.stringify(rebuilds()));
check('a rebuild draws the static casters around the new box', passes.at(-2).drawn.includes('house'));

// ---------------------------------------------------------------- the sun turns
const turn = (deg) => { atmo.setTime(atmo.hours + deg / 15); };
const r0 = rebuilds(), d0 = axes().z.clone();
turn(0.1); frame(X, Z);
check('sun turned 0.1 deg (under sunAngle): no rebuild, the cascade keeps the cache\'s direction', sameReb(rebuilds(), r0) && Math.abs(axes().z.dot(d0) - 1) < 1e-12, JSON.stringify(rebuilds()));
turn(0.4); frame(X, Z);
check("sun turned 0.5 deg: a 'sun' rebuild at the new direction", cache.rebuilds.sun === 1 && axes().z.dot(d0) < Math.cos(0.2 * Math.PI / 180), JSON.stringify(rebuilds()));
const total = () => Object.values(cache.rebuilds).reduce((a, n) => a + n, 0), t0 = total();
atmo.maxCasterHeight = 320; frame(X, Z);
check("the light's distance changes (taller casters): a rebuild", total() === t0 + 1, JSON.stringify(rebuilds()));

// ---------------------------------------------------------------- caster changes, streamed tiles
const r1 = rebuilds();
cache.invalidate('tiles', new THREE.Box3(new THREE.Vector3(5000, 0, 5000), new THREE.Vector3(5100, 50, 5100)));
frame(X, Z);
check('a tile far outside the cache volume: no rebuild', sameReb(rebuilds(), r1));
// MapWorld frees a streamed tile holding the house (its _tileDispose, on a stand-in world)
const world = Object.create(MapWorld.prototype);
Object.assign(world, { atmo, group: scene, farBuildings: null, occlusion: null });
const tile = { minX: 0, maxX: 20, minZ: 0, maxZ: 20, maxH: 20, objs: [house], ids: [] };
world._tileDispose(tile);
p = frame(X, Z);
check("MapWorld frees a tile in the cache volume: a 'tiles' rebuild", cache.rebuilds.tiles === 1, JSON.stringify(rebuilds()));
check('the rebuilt cache no longer holds the tile\'s casters', !p[0].drawn.includes('house') && p[0].drawn.includes('tower'), p[0].drawn.join(','));
tower.scale.y = 2; tower.updateMatrixWorld();
cache.invalidate('caster', new THREE.Box3().setFromObject(tower));
frame(X, Z);
check("a static caster changed: invalidate('caster', box) rebuilds", cache.rebuilds.caster === 1, JSON.stringify(rebuilds()));
p = frame(X, Z);
check('then a still frame: copy + moving pass only', p.length === 1 && p[0].drawn.join(',') === 'car');

const f0 = cache.rebuilds.first, kids = scene.children;
scene.children = [tower]; frame(X, Z); scene.children = kids; p = frame(X, Z);
check("Engine.warmUp's stand-ins (another children array), then the scene again: a 'first' rebuild each", cache.rebuilds.first === f0 + 2 && p[0].drawn.includes('tower'), JSON.stringify(rebuilds()));

// ---------------------------------------------------------------- off and on
cache.enabled = false;
p = frame(X, Z);
check('enabled = false: one pass with every caster (three alone)', p.length === 1 && p[0].drawn.includes('tower') && p[0].drawn.includes('car'), p[0].drawn.join(','));
cache.enabled = true;
frame(X, Z);
check("back on: a 'first' rebuild", cache.rebuilds.first === f0 + 3, JSON.stringify(rebuilds()));
sun.shadow.autoUpdate = false;
p = frame(X, Z);
check('a light that does not update this frame: no pass, no copy', p.length === 0);
sun.shadow.autoUpdate = true;
cache.dispose();
check('dispose: three\'s own render and updateMatrices back', sm.render !== cache._render && !Object.prototype.hasOwnProperty.call(sun.shadow, 'updateMatrices'));

console.log(results.join('\n'));
console.log(failures ? `\n${failures} FAILED` : `\nall ${results.length} passed`);
process.exit(failures ? 1 : 0);
