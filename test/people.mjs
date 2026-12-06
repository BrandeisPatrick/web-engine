// Headless checks for the people helpers (src/world/People.js), the people baker's image code (tools/bake-people.mjs)
// and the baked files (samples/public/people/*.glb): smooth normals keep hard edges, flat-coloured parts merge into
// one skinned mesh, finishPerson fits / lights / bounds a model and gives a person its own cloth colours, the light
// patch finds its anchors in this three.js (also for the packed normal / roughness map), contact shadows follow the
// feet, the bake's normal maps are OpenGL-green and its roughness is sane, every baked person stays inside the budget
// (triangles, joints, draw calls, bytes) with its facial bones, clips, speeds and licence notice, the clip libraries fit
// a person with the feet on the ground, PersonFace turns the head and eyes, blinks and talks, and the sidewalk crowd
// (samples/nyc-night/pedestrians.js, on the real files) has its roles, keeps people apart and never flips round in one
// frame. No browser (the GLBs are read without their images).
// Run: node test/people.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { finishPerson, personLight, personVariety, clothMatrix, smoothNormals, mergePersonParts, ContactShadows, DEFAULT_PERSON_LIGHT, personClips, PersonFace, BLINK_OFFSET } from '../src/world/People.js';
import { roadStyle } from '../src/world/RoadNetwork.js';
import { PEOPLE, CLIPS, LIBRARY, decodeTga, resizeImage, encodePng, normalRoughness, specToRoughness, normalConvention } from '../tools/bake-people.mjs';

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? '  ' + detail : ''}`);
}
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** A two-bone skinned figure: a box `h` tall on a root bone with a left and a right foot bone, in `parts` flat-coloured meshes. */
function figure({ h = 2, parts = 1, masked = false, textured = false, scale = 1 } = {}) {
  const root = new THREE.Group(), hips = new THREE.Bone(), footL = new THREE.Bone(), footR = new THREE.Bone();
  hips.name = 'Hips'; footL.name = 'Bip01_L_Foot'; footR.name = 'Bip01_R_Foot';
  hips.position.set(0, h / 2, 0); footL.position.set(-0.1, -h / 2 + 0.08, 0); footR.position.set(0.1, -h / 2 + 0.08, 0);
  hips.add(footL, footR); root.add(hips);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([hips, footL, footR]);
  const meshes = [];
  for (let i = 0; i < parts; i++) {
    const g = new THREE.BoxGeometry(0.5, h / parts, 0.3).translate(0, h / parts * (i + 0.5), 0).toNonIndexed();
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, k) => (k % 4 === 0 ? 1 : 0)), 4));
    if (masked) g.setAttribute('_people', new THREE.Uint8BufferAttribute(Uint8Array.from({ length: n * 4 }, (_, k) => [255, 0, 255, 255][k % 4]), 4, true));
    const m = new THREE.MeshStandardMaterial({ color: [0x224466, 0x664422, 0x888888][i % 3], metalness: 0.4, roughness: 0.4, name: ['Shirt', 'Pants', 'Skin'][i % 3] });
    if (textured) m.map = new THREE.Texture();
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh); meshes.push(mesh);
  }
  root.scale.setScalar(scale);
  return { root, hips, footL, footR, meshes };
}

// ---- smooth normals
{
  const flat = new THREE.IcosahedronGeometry(1, 2); flat.computeVertexNormals(); // non-indexed: one normal per face
  const change = smoothNormals(flat);
  const N = flat.attributes.normal, P = flat.attributes.position, v = new THREE.Vector3(), p = new THREE.Vector3();
  let worst = 1;
  for (let i = 0; i < N.count; i++) worst = Math.min(worst, v.fromBufferAttribute(N, i).dot(p.fromBufferAttribute(P, i).normalize()));
  check('smoothNormals: a faceted sphere shades round', worst > 0.995 && change > 0.05, `worst n.r ${worst.toFixed(4)}, mean change ${change.toFixed(3)} rad`);
  check('smoothNormals: a second pass changes nothing', smoothNormals(flat, 1.15, false) < 1e-3);
  const box = new THREE.BoxGeometry(1, 1, 1), before = box.attributes.normal.array.slice();
  const boxChange = smoothNormals(box);
  check('smoothNormals: a box keeps its hard edges (90 degrees is past the crease)', boxChange < 1e-6 && box.attributes.normal.array.every((x, i) => near(x, before[i])));
  const soft = new THREE.BoxGeometry(1, 1, 1); smoothNormals(soft, 2);
  const c = new THREE.Vector3().fromBufferAttribute(soft.attributes.normal, 0);
  check('smoothNormals: with a wider crease the corners round', near(Math.abs(c.x), Math.abs(c.y), 1e-3) && near(Math.abs(c.y), Math.abs(c.z), 1e-3), c.toArray().map((x) => x.toFixed(2)).join(' '));
  const sphere = new THREE.SphereGeometry(1, 16, 12), posBefore = sphere.attributes.position.array.slice(), idx = sphere.index.array.slice();
  check('smoothNormals: a smooth mesh measures as smooth', smoothNormals(sphere, 1.15, false) < 0.05);
  smoothNormals(sphere);
  check('smoothNormals: positions and indices untouched', sphere.attributes.position.array.every((x, i) => x === posBefore[i]) && sphere.index.array.every((x, i) => x === idx[i]));
}

// ---- one draw call
{
  const f = figure({ parts: 3 });
  const total = f.meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  const merged = mergePersonParts(f.root, { Shirt: 0xff0000 });
  const meshes = []; f.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const g = meshes[0].geometry;
  check('merge: three flat parts on one skeleton become one skinned mesh', merged.length === 1 && meshes.length === 1 && meshes[0].isSkinnedMesh && meshes[0].skeleton.bones.length === 3);
  check('merge: every vertex kept, with skin weights and colours', g.attributes.position.count === total && !!g.attributes.skinIndex && !!g.attributes.skinWeight && !!g.attributes.color && meshes[0].material.vertexColors === true);
  const col = g.attributes.color;
  check('merge: recolour by material name', near(col.getX(0), 1) && near(col.getY(0), 0) && near(col.getZ(0), 0));
  check('merge: other parts keep their colour', near(col.getX(total - 1), new THREE.Color(0x888888).r, 1e-3));
  const t = figure({ parts: 2, textured: true });
  check('merge: textured parts are left alone', mergePersonParts(t.root).length === 0 && t.root.children.filter((o) => o.isMesh).length === 2);
}

// ---- finishPerson
{
  const f = figure({ h: 2, scale: 0.01 }); // a model in centimetre-like units
  f.root.position.set(0.3, 0, 0);
  const r = finishPerson(f.root, { height: 1.75, build: 1.1 });
  const holder = new THREE.Group().add(f.root); holder.updateMatrixWorld(true);
  for (const m of r.meshes) m.boundingBox = null;
  const box = new THREE.Box3().setFromObject(f.root);
  check('finish: fitted to the height with the feet at 0', near(box.max.y - box.min.y, 1.75, 1e-3) && near(box.min.y, 0, 1e-3), `${box.min.y.toFixed(4)} .. ${box.max.y.toFixed(4)}`);
  check('finish: centred on x / z, build widens only x and z', near((box.min.x + box.max.x) / 2, 0, 1e-3) && near((box.min.z + box.max.z) / 2, 0, 1e-3) && near((box.max.x - box.min.x) / (box.max.y - box.min.y), 0.5 / 2 * 1.1, 1e-3));
  const mesh = r.meshes[0], mat = r.materials[0];
  check('finish: shadows, culling bounds round the pose', mesh.castShadow && mesh.receiveShadow && mesh.frustumCulled && mesh.boundingSphere && mesh.boundingSphere.radius > 0);
  const s = mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  check('finish: the bounding sphere holds the whole figure', s.containsPoint(new THREE.Vector3(0, 0, 0)) && s.containsPoint(new THREE.Vector3(0, 1.75, 0)), `r ${s.radius.toFixed(2)} at y ${s.center.y.toFixed(2)}`);
  check('finish: cloth is not metal, people light on', mat.metalness === 0 && mat.roughness >= 0.6 && mat.defines.PEOPLE_LIGHT === '' && !('PEOPLE_MASK' in mat.defines) && !!mat.userData.personLight);
  check('finish: returns the height', r.height === 1.75);
  const again = finishPerson(figure().root, { cull: false, light: false, castShadow: false });
  check('finish: options off', again.meshes[0].frustumCulled === false && !again.materials[0].userData.personLight && again.meshes[0].castShadow === false && near(again.height, 2, 1e-3));

  // a faceted, flat-coloured character: one mesh, smooth normals
  const low = figure({ parts: 3 });
  for (const m of low.meshes) m.geometry = new THREE.IcosahedronGeometry(0.4, 1).translate(0, 1, 0), m.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(m.geometry.attributes.position.count * 4), 4)), m.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: m.geometry.attributes.position.count * 4 }, (_, k) => (k % 4 === 0 ? 1 : 0)), 4));
  const lr = finishPerson(low.root, { recolour: { Shirt: 0x112233 } });
  const ln = lr.meshes[0].geometry.attributes.normal, lp = lr.meshes[0].geometry.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3();
  let radial = 1; for (let i = 0; i < ln.count; i++) radial = Math.min(radial, a.fromBufferAttribute(ln, i).dot(b.fromBufferAttribute(lp, i).sub(new THREE.Vector3(0, 1, 0)).normalize()));
  check('finish: a low-poly character is merged and smoothed', lr.meshes.length === 1 && radial > 0.98, `worst n.r ${radial.toFixed(3)}`);

  // a baked person: cloth colours are this person's own
  const m1 = figure({ masked: true, textured: true }), shared = m1.meshes[0].material;
  const plain = finishPerson(m1.root, {});
  check('finish: without clothes the file\'s material is patched in place (masked)', plain.materials[0] === shared && shared.defines.PEOPLE_MASK === '');
  const m2 = figure({ masked: true, textured: true }); m2.meshes[0].material = shared;
  const dressed = finishPerson(m2.root, { clothes: { top: { tint: 0x808080 }, legs: { hue: 1 } } });
  const U = dressed.materials[0].userData.personLight;
  check('finish: clothes clone the material', dressed.materials[0] !== shared && dressed.materials[0].defines.PEOPLE_MASK === '' && dressed.materials[0].map === shared.map);
  check('finish: and set this person\'s cloth matrices only', !!U && U !== shared.userData.personLight && near(U.uPeopleTop.value.elements[0], new THREE.Color(0x808080).r, 1e-4) && shared.userData.personLight.uPeopleTop.value.elements[0] === 1);
  const hairy = figure({ parts: 2, textured: true }); hairy.meshes[1].material.alphaTest = 0.4;
  const hr = finishPerson(hairy.root, {});
  check('finish: alpha-tested hair cards do not cast shadows, the body does', hr.meshes[0].castShadow === true && hr.meshes[1].castShadow === false && hr.meshes[1].receiveShadow === true);
  const tinted = figure({ textured: true }), tsrc = tinted.meshes[0].material, tr = finishPerson(tinted.root, { tint: 0x808080 });
  check('finish: tint clones a textured material', tr.materials[0] !== tsrc && near(tr.materials[0].color.r, tsrc.color.r * new THREE.Color(0x808080).r, 1e-4));
}

// ---- the light patch: its anchors exist in this three.js
{
  const mat = new THREE.MeshStandardMaterial(), U = personLight(mat, { rim: 2 }, { mask: true });
  check('light: uniforms (wrap, rim, ambient, ao), options over the defaults', U.uPeople.value.x === DEFAULT_PERSON_LIGHT.wrap && U.uPeople.value.y === 2 && U.uPeople.value.w === DEFAULT_PERSON_LIGHT.ao);
  check('light: idempotent', personLight(mat) === U);
  check('light: only standard / physical materials', personLight(new THREE.MeshBasicMaterial()) === null && personLight(mat.clone(), false) === null);
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  const warn = console.warn; let warned = ''; console.warn = (m) => { warned = String(m); };
  mat.onBeforeCompile(sh, null);
  console.warn = warn;
  check('light: no missing anchor', warned === '', warned);
  check('light: vertex shader reads the mask', sh.vertexShader.includes('attribute vec4 _people;') && sh.vertexShader.includes('vPeople = _people.rgb;'));
  const fsrc = sh.fragmentShader;
  check('light: fragment shader has the wrap / rim block, the cloth colours and the ambient edge', fsrc.includes('uPeople.x') && fsrc.includes('pRim') && fsrc.includes('uPeopleTop * diffuseColor.rgb') && fsrc.includes('pEdgeA') && !fsrc.includes('#include <lights_physical_pars_fragment>'));
  check('light: shares the uniform objects with the program', sh.uniforms.uPeople === U.uPeople && sh.uniforms.uPeopleLegs === U.uPeopleLegs);
  check('light: its own program cache key', mat.customProgramCacheKey().includes('people-light') && mat.customProgramCacheKey() !== new THREE.MeshStandardMaterial().customProgramCacheKey());
  let chained = 0; const m2 = new THREE.MeshStandardMaterial(); m2.onBeforeCompile = () => { chained++; };
  personLight(m2); m2.onBeforeCompile({ uniforms: {}, vertexShader: sh.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }, null);
  check('light: an earlier onBeforeCompile still runs', chained === 1);
}

// ---- cloth colours and variety
{
  const I = clothMatrix({}).elements;
  check('cloth: identity by default', [1, 0, 0, 0, 1, 0, 0, 0, 1].every((x, i) => near(I[i], x, 1e-6)));
  const grey = new THREE.Vector3(0.5, 0.5, 0.5).applyMatrix3(clothMatrix({ hue: 1.3, sat: 0.4 }));
  check('cloth: a hue turn keeps grey grey', near(grey.x, 0.5, 1e-5) && near(grey.y, 0.5, 1e-5) && near(grey.z, 0.5, 1e-5));
  const red = new THREE.Vector3(1, 0, 0).applyMatrix3(clothMatrix({ sat: 0 }));
  check('cloth: saturation 0 leaves the luma', near(red.x, 0.2126, 1e-4) && near(red.y, 0.2126, 1e-4) && near(red.z, 0.2126, 1e-4));
  const turned = new THREE.Vector3(1, 0, 0).applyMatrix3(clothMatrix({ hue: Math.PI * 2 / 3 }));
  check('cloth: a third of a turn takes red to another primary', near(turned.x + turned.y + turned.z, 1, 1e-5) && Math.max(turned.y, turned.z) > 0.99, turned.toArray().map((x) => x.toFixed(2)).join(' '));
  const t = new THREE.Vector3(1, 1, 1).applyMatrix3(clothMatrix({ tint: 0x804020 })), tc = new THREE.Color(0x804020);
  check('cloth: tint multiplies', near(t.x, tc.r, 1e-5) && near(t.y, tc.g, 1e-5) && near(t.z, tc.b, 1e-5));
  const a = personVariety(rng(7)), b = personVariety(rng(7)); let ok = true; const R = rng(99);
  for (let i = 0; i < 200; i++) { const v = personVariety(R); if (!(v.height >= 0.95 && v.height <= 1.05 && v.build >= 0.94 && v.build <= 1.07 && v.clothes.top && v.clothes.legs)) ok = false; }
  check('variety: seeded, within its ranges', JSON.stringify(a) === JSON.stringify(b) && ok);
}

// ---- contact shadows
{
  const sh = new ContactShadows({ max: 4, radius: 0.5, lift: 0.01 });
  const f = figure({ h: 2 }), holder = new THREE.Group().add(f.root);
  holder.position.set(10, 3, -4); holder.rotation.y = Math.PI / 2;
  const i = sh.add(holder, f.root);
  check('shadows: a person takes a slot, feet found by name', i === 0 && sh.mesh.count === 1 && sh.people[0].feet[0] === f.footL && sh.people[0].feet[1] === f.footR);
  sh.update(3);
  const m = new THREE.Matrix4().fromArray(sh.mesh.instanceMatrix.array, 0), p = new THREE.Vector3().setFromMatrixPosition(m);
  check('shadows: the quad lies on the ground between the feet', near(p.x, 10, 1e-4) && near(p.y, 3.01, 1e-5) && near(p.z, -4, 1e-4), p.toArray().map((x) => x.toFixed(3)).join(' '));
  const ft = sh.mesh.geometry.attributes.aFeet.array, fd = sh.mesh.geometry.attributes.aFade.array;
  check('shadows: feet in the quad\'s frame (left at -x, right at +x, whatever the heading)', near(ft[0], -0.2, 1e-3) && near(ft[1], 0, 1e-3) && near(ft[2], 0.2, 1e-3) && near(ft[3], 0, 1e-3), Array.from(ft.slice(0, 4)).map((x) => x.toFixed(3)).join(' '));
  check('shadows: both feet down, the whole shadow on', fd[0] === 1 && fd[1] === 1 && fd[2] === 1);
  f.footL.position.y += 0.11; f.footL.position.z += 0.3; sh.update(3);
  check('shadows: a lifted foot fades and its blob follows it', near(fd[0], 0.5, 1e-3) && fd[1] === 1 && ft[1] !== 0);
  holder.position.y = 3.6; sh.update(3);
  check('shadows: off the ground the whole shadow fades', near(fd[2], 0.5, 1e-3));
  holder.position.y = 3; sh.update((x, z) => (x > 5 ? 2.5 : 0));
  check('shadows: ground from a function', near(new THREE.Vector3().setFromMatrixPosition(m.fromArray(sh.mesh.instanceMatrix.array, 0)).y, 2.51, 1e-5));
  const g2 = new THREE.Group(); const j = sh.add(g2);
  sh.update(0);
  check('shadows: a holder without feet still gets a blob', j === 1 && sh.mesh.count === 2 && sh.mesh.geometry.attributes.aFade.array[5] === 1);
  sh.add(new THREE.Group()); sh.add(new THREE.Group());
  check('shadows: the pool is bounded', sh.add(new THREE.Group()) === -1 && sh.mesh.count === 4);
  sh.remove(0);
  check('shadows: remove frees a slot', sh.mesh.count === 3 && sh.people.length === 3);
  sh.opacity = 0.4;
  check('shadows: opacity, one transparent draw without depth writes', sh.material.uniforms.uOpacity.value === 0.4 && sh.material.transparent && !sh.material.depthWrite && sh.mesh.isInstancedMesh);
}

// ---- the baker's image code
{
  // 2 x 2, 24 bits, bottom-up, BGR: bottom row red, green; top row blue, white
  const tga = Buffer.concat([Buffer.from([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 24, 0]), Buffer.from([0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255])]);
  const im = decodeTga(tga);
  check('tga: decoded top-down as RGBA', im.width === 2 && im.height === 2 && Array.from(im.data).join() === [0, 0, 255, 255, 255, 255, 255, 255, 255, 0, 0, 255, 0, 255, 0, 255].join());
  const rle = Buffer.concat([Buffer.from([0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 32, 0x28]), Buffer.from([0x83, 10, 20, 30, 40])]);
  check('tga: run-length, 32 bits, top-down', Array.from(decodeTga(rle).data).join() === new Array(4).fill([30, 20, 10, 40]).flat().join());
  const big = { width: 4, height: 4, data: Uint8Array.from({ length: 64 }, (_, k) => (k % 4 === 3 ? 255 : (k >> 2) % 4 < 2 ? 100 : 200)) };
  const half = resizeImage(big, 2, 2);
  check('resize: area mean', half.data[0] === 100 && half.data[4] === 200 && half.data[3] === 255);
  const edge = resizeImage({ width: 2, height: 1, data: Uint8Array.from([200, 100, 50, 255, 0, 0, 0, 0]) }, 1, 1, true);
  check('resize: alpha-weighted colour (no dark fringe at a cut-out)', edge.data[0] >= 199 && edge.data[3] === 128, Array.from(edge.data).join(' '));
  const png = encodePng(big), ihdr = png.readUInt32BE(8) === 13 && png.toString('latin1', 12, 16) === 'IHDR';
  const idatLen = png.readUInt32BE(33), raw = zlib.inflateSync(png.subarray(41, 41 + idatLen));
  check('png: signature, header, the rows inflate', png.readUInt32BE(0) === 0x89504e47 && ihdr && png.readUInt32BE(16) === 4 && png.readUInt32BE(20) === 4 && raw.length === 4 * (4 * 4 + 1));
}

// ---- the baker's normal / roughness maps
{
  // a height field and its normal map in the OpenGL convention (+Y up the image): n = normalize(-dh/dx, +dh/drow, 1)
  const W = 64, H = 64, h = (x, y) => Math.sin(x / 5) * Math.cos(y / 7) * 3 + Math.sin((x + y) / 9) * 2;
  const gl = { width: W, height: H, data: new Uint8Array(W * H * 4) }, dx = { width: W, height: H, data: new Uint8Array(W * H * 4) };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = -(h(x + 1, y) - h(x - 1, y)) / 2, b = (h(x, y + 1) - h(x, y - 1)) / 2, l = Math.hypot(a, b, 1), o = (y * W + x) * 4;
    gl.data.set([Math.round((a / l * 0.5 + 0.5) * 255), Math.round((b / l * 0.5 + 0.5) * 255), Math.round((1 / l * 0.5 + 0.5) * 255), 255], o);
    dx.data.set([gl.data[o], 255 - gl.data[o + 1], gl.data[o + 2], 255], o);
  }
  const cg = normalConvention(gl), cd = normalConvention(dx);
  check('normals: an OpenGL map is curl-free in the OpenGL reading, a DirectX one in its own', cg.opengl * 5 < cg.directx && cd.directx * 5 < cd.opengl, `${cg.opengl.toExponential(1)} / ${cg.directx.toExponential(1)}; ${cd.opengl.toExponential(1)} / ${cd.directx.toExponential(1)}`);
  check('roughness: cloth and skin matte, leather satin, eyes and teeth glossy, within [0.08, 0.92]', near(specToRoughness(0), 0.92) && specToRoughness(10) > 0.85 && specToRoughness(30) > 0.85 && specToRoughness(100) > 0.4 && specToRoughness(100) < 0.6 && specToRoughness(220) < 0.12 && near(specToRoughness(255), 0.08),
    [0, 10, 30, 100, 220].map((s) => specToRoughness(s).toFixed(2)).join(' '));
  const flat = { width: 4, height: 4, data: new Uint8Array(64).fill(255).map((v, i) => [128, 128, 255, 255][i % 4]) };
  const spec = { width: 4, height: 4, data: new Uint8Array(64).map((v, i) => (i % 4 === 3 ? 255 : 220)) };
  const nr = normalRoughness(flat, spec, 2, 2);
  check('normal / roughness: a flat normal stays flat, B is the roughness', nr.width === 2 && Math.abs(nr.data[0] - 128) <= 1 && Math.abs(nr.data[1] - 128) <= 1 && near(nr.data[2] / 255, specToRoughness(220), 0.01), Array.from(nr.data.slice(0, 4)).join(' '));
  // a downsample of normals that disagree (a fine fold) is rougher than its texels
  const folds = { width: 2, height: 1, data: Uint8Array.from([230, 128, 168, 255, 26, 128, 168, 255]) };
  const rf = normalRoughness(folds, null, 1, 1);
  check('normal / roughness: disagreeing normals in one texel make it rougher (no sparkle)', rf.data[2] / 255 > specToRoughness(0) - 0.001 && Math.abs(rf.data[0] - 128) <= 1, Array.from(rf.data).join(' '));
  check('normal / roughness: padding (black) reads as flat', normalRoughness({ width: 1, height: 1, data: Uint8Array.from([0, 0, 0, 255]) }, null, 1, 1).data[0] === 128);
}

// ---- the light patch with the packed normal / roughness map
{
  const mat = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() }); mat.userData.people = { normalRoughness: true };
  const U = personLight(mat, true, { mask: true });
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  const warn = console.warn; let warned = ''; console.warn = (m) => { warned = String(m); };
  mat.onBeforeCompile(sh, null);
  console.warn = warn;
  check('packed normals: the bake\'s extras switch them on, no missing anchor', !!U && mat.defines.PEOPLE_NR === '' && warned === '', warned);
  check('packed normals: roughness from B and the normal\'s z rebuilt, inside the chunks', sh.fragmentShader.includes('roughnessFactor *= pNR.b') && sh.fragmentShader.includes('mapN.z = sqrt') && !sh.fragmentShader.includes('#include <roughnessmap_fragment>') && !sh.fragmentShader.includes('#include <normal_fragment_maps>'));
  check('packed normals: a program of their own', mat.customProgramCacheKey().includes('-nr'));
  const plain = new THREE.MeshStandardMaterial(); personLight(plain);
  check('packed normals: off for other materials', !('PEOPLE_NR' in plain.defines) && !plain.customProgramCacheKey().includes('-nr'));
}

// ---- the baked people
const DIR = here('../samples/public/people/');
/** A GLB without its images (Node has no image decoder), parsed by three's GLTFLoader. */
async function loadGlb(file) {
  const buf = fs.readFileSync(DIR + file), jl = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) { if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture; delete m.normalTexture; }
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const rest = buf.subarray(20 + jl), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const out = Buffer.concat([head, js, rest]);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength), '', res, rej));
  // stand-ins for the maps (finishPerson merges untextured parts)
  gltf.scene.traverse((o) => { if (o.isMesh) o.material.map = new THREE.Texture(); });
  return gltf;
}
{
  const dir = DIR;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
  const libs = ['clips-m.glb', 'clips-f.glb'];
  check('baked: one file per person of the baker\'s list, and the two clip libraries', files.join() === [...PEOPLE.map((p) => `${p.id}.glb`), ...libs].sort().join(), files.join(' '));
  const credits = fs.readFileSync(dir + 'CREDITS.md', 'utf8'), licence = fs.readFileSync(dir + 'LICENSE-Rocketbox.md', 'utf8');
  check('baked: the licence text ships next to the files', licence.includes('MIT License') && licence.includes('Copyright (c) 2020 Microsoft') && licence.includes('Permission is hereby granted'));
  const game = fs.readFileSync(here('../samples/nyc-night/pedestrians.js'), 'utf8'), list = /export const PEOPLE = \[([^\]]+)\]/.exec(game);
  const ids = list ? list[1].split(',').map((s) => s.trim().replace(/'/g, '')) : [];
  check('baked: the demo\'s list names files that exist', ids.length > 0 && ids.every((id) => files.includes(`${id}.glb`)), ids.join(' '));
  let total = 0;
  for (const f of files.filter((x) => !libs.includes(x))) {
    const b = fs.readFileSync(dir + f), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    total += b.length;
    const prims = j.meshes.flatMap((m) => m.primitives), tris = prims.reduce((s, p) => s + j.accessors[p.indices].count / 3, 0);
    const person = (j.scenes[0].extras || {}).person || {}, clips = j.animations.map((a) => a.name);
    const pos = j.accessors[prims[0].attributes.POSITION];
    const names = j.nodes.map((n) => n.name), face = ['LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop', 'MJaw'].filter((n) => !names.includes(`Bip01_${n}`));
    const problems = [];
    if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(8) !== b.length) problems.push('not a whole GLB');
    if (b.length > 1.25e6) problems.push(`${b.length} bytes`);
    if (prims.length > 2) problems.push(`${prims.length} primitives`);
    if (tris > 15000 || tris < 3000) problems.push(`${tris} triangles`);
    if (j.skins.length !== 1 || j.skins[0].joints.length > 64) problems.push(`${j.skins[0].joints.length} joints`);
    if (face.length) problems.push(`no facial bones ${face}`);
    if (Object.keys(CLIPS).some((c) => !clips.includes(c))) problems.push(`clips ${clips}`);
    if (!(person.speed && person.speed.Walk > 1 && person.speed.Walk < 1.8 && person.speed.Run > 4 && person.speed.Idle === 0)) problems.push(`speeds ${JSON.stringify(person.speed)}`);
    if (!(person.height > 1.5 && person.height < 2 && near(pos.max[1] - pos.min[1], person.height, 0.02) && Math.abs(pos.min[1]) < 0.01)) problems.push(`height ${person.height}, y ${pos.min[1]} .. ${pos.max[1]}`);
    if (!(person.legs > 0.6 && person.legs < 1 && /^[mf]$/.test(person.sex) && Object.keys(person.floor || {}).length >= Object.keys(LIBRARY).length - 1)) problems.push(`legs / sex / floors ${person.legs} ${person.sex} ${Object.keys(person.floor || {}).length}`);
    if (prims[0].attributes._PEOPLE === undefined || prims[0].attributes.COLOR_0 !== undefined) problems.push('mask attribute');
    if (!/MIT License/.test(j.asset.copyright) || !/Microsoft/.test(j.asset.copyright)) problems.push('copyright');
    const body = j.materials[0];
    if (j.materials.length !== prims.length || j.images.length !== prims.length + 1) problems.push('one material per primitive, a colour and a normal image for the body');
    if (!(body.normalTexture && body.extras && body.extras.people && body.extras.people.normalRoughness && body.pbrMetallicRoughness.roughnessFactor === 1)) problems.push('packed normal / roughness map');
    if (!credits.includes(`\`${f}\``)) problems.push('not in CREDITS.md');
    check(`baked: ${f}`, problems.length === 0, problems.length ? problems.join('; ') : `${(b.length / 1e6).toFixed(2)} MB, ${tris} triangles, ${prims.length} draw(s), ${j.skins[0].joints.length} joints, walk ${person.speed.Walk} m/s`);
  }
  for (const f of libs) {
    const b = fs.readFileSync(dir + f), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    total += b.length;
    const info = (j.scenes[0].extras || {}).peopleClips || {}, clips = j.animations.map((a) => a.name);
    const walks = j.animations.filter((a) => /^Walk/.test(a.name));
    const problems = [];
    if (j.meshes) problems.push('has a mesh');
    if (Object.keys(LIBRARY).some((c) => !clips.includes(c))) problems.push(`clips ${clips}`);
    if (!(info.legs > 0.6 && info.root === 'Bip01' && info.sex === f[6])) problems.push(`extras ${JSON.stringify(info)}`);
    if (!walks.every((a) => a.extras.speed > 0.5 && a.extras.speed < 2)) problems.push(`walk speeds ${walks.map((a) => a.extras.speed)}`);
    if (b.length > 0.8e6) problems.push(`${b.length} bytes`);
    if (!credits.includes(`\`${f}\``)) problems.push('not in CREDITS.md');
    check(`baked: ${f}`, problems.length === 0, problems.length ? problems.join('; ') : `${(b.length / 1e6).toFixed(2)} MB, ${clips.length} clips, walks ${walks.map((a) => a.extras.speed).join(' ')} m/s`);
  }
  check('baked: the set stays within 30 MB', total < 30e6, `${(total / 1e6).toFixed(2)} MB in ${files.length} files`);
}

// ---- library clips fitted to a person; a face that lives (real files, without their images)
{
  const man = await loadGlb('man-grey-jacket.glb'), woman = await loadGlb('woman-leather-jacket.glb'), lib = await loadGlb('clips-m.glb');
  const clips = personClips(man, lib), info = man.scene.userData.person;
  check('personClips: every library clip, cached per person and library', clips.length === lib.animations.length && personClips(man, lib) === clips && personClips(woman, lib) !== clips);
  const walk = clips.find((c) => c.name === 'WalkCasual'), src = lib.animations.find((c) => c.name === 'WalkCasual');
  const k = info.legs / lib.scene.userData.peopleClips.legs;
  check('personClips: the speed scales with the legs', near(walk.userData.speed, src.userData.speed * k, 1e-6), `${src.userData.speed} -> ${walk.userData.speed.toFixed(3)} m/s`);
  // feet on the ground: the lowest foot bone over each clip sits where it sits in the person's own idle (the ankle)
  const footLow = (clip) => {
    const m = SkeletonUtils.clone(man.scene), mixer = new THREE.AnimationMixer(m), a = mixer.clipAction(clip); a.play();
    const feet = []; m.traverse((o) => { if (o.isBone && /Foot$/.test(o.name)) feet.push(o); });
    let low = Infinity; const v = new THREE.Vector3();
    for (let t = 0; t <= clip.duration; t += clip.duration / 24) { mixer.setTime(t); m.updateMatrixWorld(true); for (const f of feet) low = Math.min(low, v.setFromMatrixPosition(f.matrixWorld).y); }
    return low;
  };
  const ref = footLow(man.animations.find((c) => c.name === 'Idle'));
  const off = ['WalkCasual', 'Wait', 'Talk', 'Texting'].map((n) => [n, footLow(clips.find((c) => c.name === n)) - ref]);
  check('personClips: the feet stay on the ground in the library clips (within 4 cm of the own idle)', off.every(([, d]) => Math.abs(d) < 0.04), off.map(([n, d]) => `${n} ${(d * 100).toFixed(1)} cm`).join(', '));
  check('personClips: nothing without the bake\'s extras', personClips({ scene: new THREE.Group() }, lib).length === 0 && personClips(man, { scene: new THREE.Group(), animations: [] }).length === 0);

  // the face: on a posed clone, a target to the person's left and up turns the head there and the eyes lead
  const model = SkeletonUtils.clone(man.scene), holder = new THREE.Group().add(model);
  holder.rotation.y = 0.4; holder.position.set(3, 0, -2); holder.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(model); mixer.clipAction(man.animations.find((c) => c.name === 'Idle')).play(); mixer.update(0.5);
  const face = new PersonFace(model, { rand: rng(3) });
  const headFwd = () => { model.updateMatrixWorld(true); const q = face.head.getWorldQuaternion(new THREE.Quaternion()); return face._headFwd.clone().applyQuaternion(q); };
  const before = headFwd();
  const target = new THREE.Vector3(1.2, 1.6, 1.4).applyMatrix4(model.matrixWorld); // in front, to the left (+x of the person)
  for (let i = 0; i < 60; i++) { mixer.update(1 / 30); face.update(1 / 30, target); }
  const after = headFwd(), want = target.clone().sub(face.head.getWorldPosition(new THREE.Vector3())).normalize();
  check('face: the head turns toward a target in front', after.dot(want) > before.dot(want) + 0.1, `cos to target ${before.dot(want).toFixed(2)} -> ${after.dot(want).toFixed(2)}`);
  const eyeFwd = () => { const q = face.eyes[0].getWorldQuaternion(new THREE.Quaternion()); return face._eyeFwd[0].clone().applyQuaternion(q); };
  check('face: the eyes look nearer the target than the head', eyeFwd().dot(want) > after.dot(want) && eyeFwd().dot(want) > 0.9, `eye cos ${eyeFwd().dot(want).toFixed(3)}`);
  // no mixer update between two face updates: the turn is not added twice
  const q0 = face.head.quaternion.clone().normalize(), y0 = face.yaw; face.update(1 / 30, target); face.update(1 / 30, target);
  check('face: without a mixer update the head turn is not added again', face.head.quaternion.angleTo(q0) < 0.02, `${face.head.quaternion.angleTo(q0).toFixed(4)} rad, yaw ${y0.toFixed(3)} -> ${face.yaw.toFixed(3)}`);
  // behind the person: ignored, the head goes back to the clip's
  const behind = new THREE.Vector3(0, 1.6, -3).applyMatrix4(model.matrixWorld);
  for (let i = 0; i < 90; i++) { mixer.update(1 / 30); face.update(1 / 30, behind); }
  check('face: a target behind is ignored', Math.abs(face.yaw) < 0.05 && Math.abs(face.pitch) < 0.05, `yaw ${face.yaw.toFixed(3)}`);
  // blinks: within 8 s the top lids move down by the blink offset and come back
  let closed = 0, lidMax = 0; const li = face.lids.findIndex(([, w]) => w === 'top'), lid = face.lids[li][0], rest = face._lidRest[li];
  for (let i = 0; i < 240; i++) { mixer.update(1 / 30); face.update(1 / 30, null); const d = lid.position.distanceTo(rest); lidMax = Math.max(lidMax, d); if (face.blink > 0.9) closed++; }
  const full = Math.hypot(...BLINK_OFFSET.top);
  check('face: blinks (a top lid moves by the blink offset, briefly)', lidMax > full * 0.85 && closed > 0 && closed < 40, `lid ${(lidMax * 1000).toFixed(1)} mm of ${(full * 1000).toFixed(1)}, closed ${closed} of 240 frames`);
  let jawOpen = 0; for (let i = 0; i < 60; i++) { face.update(1 / 30, null, { talk: 1 }); jawOpen = Math.max(jawOpen, face.jaw.quaternion.angleTo(face._jawRest)); }
  face.rest();
  check('face: talking opens the jaw; rest() puts eyes, lids and jaw back', jawOpen > 0.005 && face.jaw.quaternion.equals(face._jawRest) && lid.position.equals(rest) && face.eyes[0].quaternion.equals(face._eyeRest[0]), `jaw ${(jawOpen * 180 / Math.PI).toFixed(1)} deg`);
}

// ---- the sidewalk crowd (samples/nyc-night/pedestrians.js) on a straight avenue: roles, separation, smooth turns
{
  const { Pedestrians, PEOPLE: IDS } = await import('../samples/nyc-night/pedestrians.js');
  const sources = await Promise.all(['man-grey-jacket.glb', 'woman-leather-jacket.glb', 'man-blazer.glb', 'woman-blazer.glb', 'clips-m.glb', 'clips-f.glb'].map(async (f) => ({ gltf: await loadGlb(f) })));
  const world = { data: { roads: [{ c: 'primary', p: [[0, 0], [0, -60]] }, { c: 'primary', p: [[0, -60], [0, -120]] }] }, getGroundHeight: () => 0 };
  const scene = new THREE.Scene();
  const peds = new Pedestrians({ scene, world, sources, count: 24, center: { x: 0, z: -60 }, radius: 400, seed: 5, keep: 400 });
  const roles = {}; for (const p of peds.people) roles[p.role] = (roles[p.role] || 0) + 1;
  check('crowd: the clip libraries are told apart from the people', peds.sources.length === 4 && peds.libs.m && peds.libs.f);
  check('crowd: walkers and standers (waiting, phones, pairs)', peds.people.length === 24 && roles.walk >= 8 && (roles.pair || 0) >= 2 && (roles.wait || 0) + (roles.text || 0) + (roles.phone || 0) >= 2, JSON.stringify(roles));
  peds.scatter(0, -60, 5);
  const pairs = peds.people.filter((p) => p.role === 'pair' && !p.follower);
  check('crowd: a pair stands about 1.1 m apart, facing each other', pairs.length > 0 && pairs.every((p) => { const q = p.partner, d = Math.hypot(p.x - q.x, p.z - q.z), f = [-Math.sin(p.yaw), -Math.cos(p.yaw)]; return d > 0.9 && d < 1.3 && (f[0] * (q.x - p.x) + f[1] * (q.z - p.z)) / d > 0.8; }));
  let close = 0, frames = 0, worstTurn = 0, clipsSeen = new Set(), talked = 0;
  const dt = 1 / 30, yaw = peds.people.map((p) => p.yaw);
  for (let i = 0; i < 30 * 40; i++) {
    peds.update(dt, 0, -60);
    for (let a = 0; a < peds.people.length; a++) {
      const p = peds.people[a];
      worstTurn = Math.max(worstTurn, Math.abs(Math.atan2(Math.sin(p.yaw - yaw[a]), Math.cos(p.yaw - yaw[a])))); yaw[a] = p.yaw;
      clipsSeen.add(p.curName); if (p.talking) talked++;
      if (i < 60 || p.state !== 'walk') continue;
      for (const q of peds.people) if (q !== p && q !== p.partner && Math.hypot(p.x - q.x, p.z - q.z) < 0.4) close++;
    }
    frames++;
  }
  check('crowd: walkers keep apart (pairs of people closer than 0.4 m, per walker-frame)', close / (frames * 24) < 0.01, `${close} close calls in ${frames} frames`);
  check('crowd: no instant about-turn (heading changes at most 4.2 rad/s)', worstTurn <= 4.2 * dt + 1e-6, `${(worstTurn / dt).toFixed(2)} rad/s at most`);
  check('crowd: many clips in play (walk styles, stops, talk, phones)', clipsSeen.size >= 8 && talked > 0, [...clipsSeen].join(' '));
  // cost: the whole update for 24 people with the distance rates, in Node
  const t0 = performance.now(); for (let i = 0; i < 300; i++) peds.update(dt, 0, -60); const ms = (performance.now() - t0) / 300;
  check('crowd: the update stays cheap (24 people, Node)', ms < 8, `${ms.toFixed(2)} ms per frame, ${(ms / 24 * 1000).toFixed(0)} us per person`);
  // a respawn starts a new activity: the person is posed at once (stopping the old actions leaves the bind pose,
  // arms 45 degrees out, and the next mixer step can be frames away)
  const arm = (p) => { let ua = null, fa = null; p.model.traverse((o) => { if (o.name === 'Bip01_L_UpperArm') ua = o; if (o.name === 'Bip01_L_Forearm') fa = o; }); const a = ua.getWorldPosition(new THREE.Vector3()), b = fa.getWorldPosition(new THREE.Vector3()); return Math.acos(-b.sub(a).normalize().y) * 180 / Math.PI; };
  for (const p of peds.people) peds._start(p, 1.3);
  scene.updateMatrixWorld();
  const arms = peds.people.map(arm);
  check('crowd: a new activity is posed at once (never the bind pose)', arms.every((a) => a < 35), `upper arm ${Math.min(...arms).toFixed(0)}..${Math.max(...arms).toFixed(0)} degrees from down`);
  check('crowd: the list holds every baked person', IDS.length === PEOPLE.length);
  // sidewalk lines stop at the kerb of a crossing street (nobody walks on its crosswalk)
  const cross = new Pedestrians({ scene: new THREE.Scene(), world: { data: { roads: [{ c: 'primary', p: [[-80, 0], [0, 0], [80, 0]] }, { c: 'secondary', p: [[0, -80], [0, 0], [0, 80]] }] }, getGroundHeight: () => 0 }, sources: [], count: 0, center: { x: 0, z: 0 }, radius: 400 });
  const hwA = roadStyle({ c: 'primary' }).hw, hwB = roadStyle({ c: 'secondary' }).hw;
  const onRoad = cross.segs.filter((g) => { for (const s of [0, g.len]) { const x = g.ax + g.tx * s, z = g.az + g.tz * s; if (Math.abs(x) < hwB && Math.abs(z) < hwA + 4) return true; if (Math.abs(z) < hwA && Math.abs(x) < hwB + 4) return true; } return false; });
  check('crowd: sidewalk lines end at the kerb of the crossing street', cross.segs.length === 8 && onRoad.length === 0, `${cross.segs.length} lines, ${onRoad.length} reach into a carriageway`);
  // a map that says where the asphalt is (MapWorld.surfaceAt): line ends on it step back onto the paving
  const asphalt = new Pedestrians({ scene: new THREE.Scene(), world: { data: { roads: [{ c: 'primary', p: [[0, 0], [0, -100]] }] }, getGroundHeight: () => 0, surfaceAt: (x, z, out) => { out.tag = z > -10 ? 'asphalt' : 'paving'; return out; } }, sources: [], count: 0, center: { x: 0, z: -50 }, radius: 400 });
  check('crowd: sidewalk line ends on asphalt (by the map) step onto the paving', asphalt.segs.length === 2 && asphalt.segs.every((g) => Math.max(g.az, g.az + g.tz * g.len) <= -10 + 1e-6), asphalt.segs.map((g) => `${g.az.toFixed(1)}..${(g.az + g.tz * g.len).toFixed(1)}`).join(' '));
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall people checks passed');
process.exit(failures ? 1 : 0);
