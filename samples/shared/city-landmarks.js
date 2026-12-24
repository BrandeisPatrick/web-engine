// Hand-built landmarks in a city: a folder of .glb models made in Blender (tools/blender/landmarks/ makes Atlanta's
// and Chicago's) standing in for the generated buildings of the map records they replace. The folder holds
// landmarks.json (per landmark: its file, the node of each level, its origin [x, z] in the map's bake frame, height,
// footprint_radius and the map record name it `replaces`, or a list of names for a model of several buildings;
// `switch`: where the mid and far levels take over; `tiles`: the repeating pictures; `clusters`: its cluster LOD file),
// the models (meshopt, three named nodes each: <name> near, <name>.mid, <name>.far, each with its children; or a
// landmark's <name>.clod.glb: the near level as a cluster hierarchy, tools/cluster-lod.mjs) and the tile pictures (one
// glTF material per tile, its tints and baked shade in the vertex colour).
//
// A city turns it on with the kit setting `landmarks: '<folder URL>/'` (samples/shared/city-game.js; ?nolandmarks:
// not). The kit imports this file only then, so a city without landmarks loads none of it. What it does:
//   - the map data first (claimLandmarks, in the city's `map.prepare`): every record with the `replaces` name whose
//     centre is within footprint_radius of the origin, and every other record whose centre lies inside one of those
//     records' outlines, is claimed (`_lm`: the building builder skips it, so no generated block and no collider
//     stays inside a model; the records stay in the data, so the corner map, trees and props still see a building).
//     A landmark with a `site` (the map has no record of it, or only of a part): every record whose centre is inside
//     site.ring is claimed too, and each of site.solid ({ p: ring, h }) joins the data as a claimed record, so the map,
//     trees and props see the building and the car hits it. city-game.js claims once more (lm.claim) when the city has
//     added its suburbs' plots to the map
//   - the models at their origins on the ground, no rotation: one mesh per tile with every level of every landmark
//     (one material per tile across all files and levels: textures loaded once), its index buffer rewritten to the
//     levels shown when one changes; the level follows the camera's distance to the origin (near to `switch.mid`, mid
//     to `switch.far`, far beyond, 2.5 % hysteresis; one distance per landmark per world update, as a MapWorld plugin
//     `landmarks`, so bench poses switch too)
//   - a set whose landmarks all have `clusters` (Atlanta): cluster LOD instead of the three levels (render/ClusterLOD.js:
//     one mesh per tile, the cut where every piece's error is under the tier's `lod.error` pixels, 2 desktop, 1.5
//     phones, frustum-culled per cluster, chosen every world update); phones load the whole hierarchy and draw its cut,
//     the desktop a landmark's `dense` hierarchy where it has one; `?noclod`: the three levels, `?nodense`: no dense one
//   - a landmark with `lazy` (landmarks.json, metres from its footprint; a clustered set's only): not loaded with the city.
//     Its claims, its colliders and its foundation are there from the start; its file is fetched when the camera comes
//     that near, one landmark at a time, the nearest first, then parsed and built LAZY_MS a frame, its new tile pictures
//     uploaded one a frame, and added as a ClusterLODBatch of its own on the loaded tiles' materials, so no shader
//     program is made in play (a tile only it uses gets a material of the same kind, hence the same program). Past the
//     range it is hidden, not freed. One the start lies near is a load job of the loading screen; a jump on the map
//     awaits prewarm(x, z) (travel/travel.js); `pending` counts what is on its way (the bench's settle waits for it)
//   - `signs` (landmarks.json): a landmark's blank sign boards; hang(signs) gives them to the city's sign layer
//     (world/Signs.js: invented brands from its atlas, inside its one draw call), city-game.js calls it
//   - the claimed records' outlines as static colliders (kind 1, as the generated buildings had); of a landmark with a
//     `site` only its solids; from 1 m under the ground, or from the landmark's `skirt`, which its walls run down to, or
//     from the solid's own `from` (metres over the landmark's ground: a bridge's deck, with the street under it)
//   - on a hilly map: at the ground of its `entrance` (landmarks.json, [x, z] in the bake frame), else near the highest
//     ground along its outline (standOn: cut into the slope from the street), with a plain foundation where the
//     ground beside a wall lies lower than the wall reaches (foundation)
//   - phones (game.desk false): never the near level of the three, no shadow casting; a set with a `phone` file
//     (landmarks.json: Chicago, Miami, New York; the mid and far levels of every landmark) loads that alone
//   - shadows: the tile meshes cast none; one positions-only mesh of every tile casts for all (desktop)
//   - a set with a night layer (landmarks.json `night`, tiles.<t>.lit: New York, Miami): lit windows, crowns and
//     screens that follow the generated buildings' night uniforms (lightLandmarks); a set without one is unchanged
//
//   const set = await loadLandmarks(url, { anisotropy });   // manifest now, set.marks: Promise of the parsed models
//   claimLandmarks(map, set.manifest)                        // pure, on city.json in the bake frame (Node: the test)
//   const lm = await cityLandmarks(url, game);  city.map.prepare = lm.prepare(city.map.prepare);  ...  await lm.place(game)
//   game.landmarks.levels() -> { id: 'near' | 'mid' | 'far' | 'clusters' | 'away' (lazy, not loaded) };
//   game.landmarks.clusters: the ClusterLODBatch of a clustered set (its .stats: clusters, triangles, uploads and ms of
//   the last update), else null;  game.landmarks.lazy: the distance-loaded ones (its .marks: { id, range, batch, ms, msMax })
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadJob } from '@vibe/engine/core';
import { polygonToBoxes } from '@vibe/engine/physics';
import { ClusterLODBatch, markMaterialMaps, readClusterLOD, releaseStaticGeometry } from '@vibe/engine/render';
import { pointInRing } from '@vibe/engine/world';

const LODS = ['near', 'mid', 'far'];
const LAZY_MS = 2, LAZY_OUT = 1.15, LAZY_RETRY = 8000; // a distance-loaded landmark: ms a frame of its build, hidden past this times its range, ms before a failed fetch is tried again
const centre = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };

/**
 * Claim the map records each landmark stands for (bake frame, before MapWorld): `_lm = <landmark id>` on every record
 * with its `replaces` name (or one of its names) within footprint_radius of its origin, on every other record
 * whose centre lies inside one of those, and on every record whose centre lies inside the ring of its `site`. The
 * solids of a site are added to the map as claimed records (`solid`), once. Can run again when the map has grown.
 * Returns { <id>: number of the map's records claimed }.
 */
export function claimLandmarks(map, manifest) {
  const B = map.buildings.filter((b) => b && b.p && b.p.length > 2), C = B.map((b) => centre(b.p)), out = {};
  for (const [id, L] of Object.entries(manifest.landmarks)) {
    const [ox, oz] = L.origin;
    const names = [].concat(L.replaces.name);
    const own = new Set(B.filter((b, i) => names.includes(b.n) && Math.hypot(C[i][0] - ox, C[i][1] - oz) <= L.footprint_radius));
    const rings = [...own].map((o) => o.p);
    if (L.site) rings.push(L.site.ring);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; // the box round the rings: most records lie outside it
    for (const p of rings) for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    B.forEach((b, i) => {
      const [x, z] = C[i];
      if (!b._lm && (own.has(b) || (x >= x0 && x <= x1 && z >= z0 && z <= z1 && rings.some((p) => pointInRing(x, z, p))))) b._lm = id;
    });
    out[id] = B.filter((b) => b._lm === id && !b.solid).length;
    if (L.site && !B.some((b) => b._lm === id && b.solid)) for (const s of L.site.solid) map.buildings.push({ p: s.p.map((q) => [...q]), h: s.h, t: 'landmark', _lm: id, solid: 1, ...(s.from !== undefined && { from: s.from, mh: s.from }) }); // (`mh`: MapWorld keeps the street under a raised part)
  }
  return out;
}

/**
 * Fetch the manifest; set.marks resolves to the parsed models: [{ id, x, z, h, r, scene (the file's), levels: { near, mid, far } (the level
 * nodes with their children), triangles, lod (a clustered file's: readClusterLOD's model, else null) }], their materials
 * shared per tile across the files (one texture each). `clusters` (default true): load the cluster LOD files of a set
 * whose landmarks all have them (set.clustered); `dense` too: a landmark's denser hierarchy where it has one (`dense`
 * in landmarks.json: tessellated, for the desktop). `phone`: the set's one file of mid and far levels where it has one,
 * in place of a file per landmark (levels.near is then missing, every mark's scene the same). A clustered set's `lazy`
 * landmarks come without their model (scene, lod null, `lazy`: the metres): set.read(id) loads one, as { ...the mark,
 * fresh: the materials only it uses }.
 */
export async function loadLandmarks(base, { anisotropy = 1, clusters = true, dense = false, phone = false } = {}) {
  const r = await fetch(`${base}landmarks.json`);
  if (!r.ok) throw new Error(`landmarks: ${base}landmarks.json ${r.status}`);
  const manifest = await r.json();
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), textures = new Map(), materials = {};
  // every file names the same tile pictures: each loads once, for whichever file asks first
  loader.register((parser) => ({
    name: 'landmark-tiles',
    loadTexture(i) {
      const uri = parser.json.images[parser.json.textures[i].source].uri;
      if (!textures.has(uri)) textures.set(uri, parser.loadTexture(i).then((t) => { t.anisotropy = anisotropy; return t; }));
      return textures.get(uri);
    },
  }));
  const clustered = clusters && Object.values(manifest.landmarks).every((L) => L.clusters);
  const small = phone && !clustered && manifest.phone ? loader.loadAsync(base + manifest.phone.file) : null;
  const facts = (id, L) => ({ id, x: L.origin[0], z: L.origin[1], h: L.height, r: L.footprint_radius, site: !!L.site, skirt: L.skirt ?? -1, entrance: L.entrance, triangles: L.triangles });
  const read = async (id) => {
    const L = manifest.landmarks[id], fresh = [];
    const gltf = await (small || loader.loadAsync(base + (!clustered ? L.file : dense && L.dense ? L.dense.file : L.clusters.file))), levels = {};
    if (!clustered) for (const [lod, node] of Object.entries(L.nodes)) if (!small || lod !== 'near') levels[lod] = gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(node));
    gltf.scene.traverse((o) => { // one per tile
      if (!o.isMesh) return;
      const name = o.material.name;
      if (!materials[name]) { materials[name] = o.material; fresh.push(o.material); }
      o.material = materials[name];
    });
    const lod = clustered ? (await readClusterLOD(gltf))[0] : null;
    if (lod) for (const p of lod.prims) p.material = materials[p.material.name];
    return { ...facts(id, L), scene: gltf.scene, levels, lod, fresh };
  };
  const marks = Promise.all(Object.entries(manifest.landmarks).map(([id, L]) => (clustered && L.lazy ? { ...facts(id, L), scene: null, levels: {}, lod: null, lazy: L.lazy }
    : read(id).then((m) => { markMaterialMaps(m.scene); return m; }))));
  return { manifest, marks, materials, clustered, read };
}

// the night layer's shader: an emissive term from the tile's mask (tiles.<t>.lit, tools/blender/landmarks/materials.py
// LIT): R window glass, G a number per window added to a hash of the tile repeat and the wall's facing (so the on /
// off pattern neither repeats with the tile nor matches face to face), B the light (warm, cool, or 1: always on in the
// vertex colour: crowns, beacons, screens). The share lit and the strength follow the generated buildings' uniforms
// (MapWorld: uNight = the atmosphere's windowGlow, uLitFrac, uWinGain); a window smaller than a pixel takes the
// average. One texture read.
const LIT_VERT = ['#include <common>', '#include <common>\nvarying float vLmS;', '#include <beginnormal_vertex>',
  '#include <beginnormal_vertex>\nvLmS = dot(floor(objectNormal.xz * 2.0 + 0.5), vec2(3.7, 11.3));'];
const LIT_FRAG = `{
  vec4 lmM = texture2D(uLmLit, vMapUv);
  vec2 lmId = floor(vMapUv) + vec2(vLmS, vLmS * 0.61);
  float lmH = fract(lmM.g + fract(sin(dot(lmId, vec2(12.9898, 78.233))) * 43758.5453));
  vec2 lmW = fwidth(vMapUv);
  float lmFar = clamp(max(lmW.x, lmW.y) * 3.0 - 0.5, 0.0, 1.0), lmP = uLitFrac * uLmFrac;
  float lmOn = mix(step(lmH, lmP), lmP, lmFar);
  vec3 lmC = mix(mix(vec3(1.0, 0.7, 0.4), vec3(0.78, 0.86, 1.0), step(0.5, lmM.b)) * (0.5 + 0.9 * fract(lmH * 7.31)), vec3(0.85, 0.68, 0.45), lmFar);
  vec3 lmE = mix(lmC * lmOn * uNight * uWinGain * uLmGain, diffuseColor.rgb * (0.3 + 1.2 * uNight), step(0.9, lmM.b)); // always on: in the texel's own colour (the plain tile is white: the vertex colour's)
  totalEmissiveRadiance += lmE * lmM.r;
}`;

/**
 * The night layer of a set whose landmarks.json has one (`night`, tiles.<t>.lit: New York's and Miami's): every tile
 * material with a mask gets the emissive term above. U: the generated buildings' uniforms to follow ({ uNight,
 * uLitFrac, uWinGain }: world.mat.facade.userData.uniforms), shared, so the landmarks' windows come on with the
 * city's; missing ones are made (set uNight yourself). Call after set.marks resolved. Returns the uniforms, or null
 * for a set without the layer (its materials and shaders stay as loaded).
 */
export async function lightLandmarks(set, base, U = {}) {
  const night = set.manifest.night;
  if (!night) return null;
  const u = { uNight: U.uNight || { value: 0 }, uLitFrac: U.uLitFrac || { value: 0.3 }, uWinGain: U.uWinGain || { value: 1.3 },
    uLmFrac: { value: night.frac ?? 1.3 }, uLmGain: { value: night.gain ?? 0.9 } };
  const loader = new THREE.TextureLoader(), T = set.manifest.tiles;
  // (set.light: the same for the materials a landmark loaded later brings)
  set.light = (mats) => Promise.all(mats.filter((mat) => T[mat.name]?.lit).map(async (mat) => {
    const tex = await loader.loadAsync(base + T[mat.name].lit);
    tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const lit = { value: tex };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uLmLit: lit });
      sh.vertexShader = sh.vertexShader.replace(LIT_VERT[0], LIT_VERT[1]).replace(LIT_VERT[2], LIT_VERT[3]);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLmS;\nuniform sampler2D uLmLit;\nuniform float uNight, uLitFrac, uWinGain, uLmFrac, uLmGain;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LIT_FRAG}`);
    };
    mat.customProgramCacheKey = () => 'landmark-lit-1';
    mat.needsUpdate = true;
  }));
  await set.light(Object.values(set.materials));
  return u;
}

// the outlines a landmark's walls stand on (world frame): its claimed records, of a `site` only its solids
const outlines = (world, m) => world.data.buildings.filter((b) => b && b._lm === m.id && b.p && b.from === undefined && (!m.site || b.solid));

/**
 * How a building of one height stands on a slope: y, the height four fifths of the ground along its outlines lies under
 * (its doors on the uphill side stay at the street; level ground: the ground), and low, the lowest there. at(x, z): the
 * ground. entrance: a point whose ground it stands at instead.
 */
export function standOn(rings, at, entrance = null) {
  const h = [];
  for (const p of rings) p.forEach((a, i) => {
    const e = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 3));
    for (let k = 0; k < n; k++) h.push(at(a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n));
  });
  h.sort((a, b) => a - b);
  return h.length ? { y: entrance ? at(...entrance) : h[Math.floor((h.length - 1) * 0.8)], low: h[0] } : null;
}

/**
 * The foundation under a building that stands at y where the ground beside its outline lies more than `reach` lower (as
 * far as its own walls go down): a wall down into the ground along those edges, and the outline's floor over it.
 * Appended to pos and nor (triangles).
 */
export function foundation(rings, y, at, reach, pos, nor) {
  for (const p of rings) {
    const n = p.length, turn = Math.sign(p.reduce((s, a, i) => { const b = p[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
    let open = false;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const nx = ((b[1] - a[1]) / l) * turn, nz = ((a[0] - b[0]) / l) * turn, mx = (a[0] + b[0]) / 2 + nx * 0.3, mz = (a[1] + b[1]) / 2 + nz * 0.3;
      if (rings.some((q) => q !== p && pointInRing(mx, mz, q))) continue; // (against another part of the building)
      let low = Infinity;
      for (let k = 0, m = Math.ceil(l / 3); k <= m; k++) low = Math.min(low, at(a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m));
      if (y - low <= reach) continue;
      open = true;
      const A = [a[0], y, a[1]], B = [b[0], y, b[1]], C = [b[0], low - 0.5, b[1]], D = [a[0], low - 0.5, a[1]];
      for (const v of turn > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]) { pos.push(...v); nor.push(nx, 0, nz); }
    }
    if (!open) continue;
    const ring = p.map((q) => new THREE.Vector2(q[0], q[1]));
    for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) {
      const [a, b, c] = t.map((k) => p[k]), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
      for (const q of up ? [a, b, c] : [a, c, b]) { pos.push(q[0], y - 0.02, q[1]); nor.push(0, 1, 0); }
    }
  }
}

/** The claimed records' outlines (a site's solids alone) as colliders, from 1 m under the ground or the skirt to their height. */
function addColliders(world, marks, ground, low) {
  const P = world.physics;
  for (const b of world.data.buildings) {
    if (!b || !b._lm || !b.p) continue;
    const i = marks.findIndex((m) => m.id === b._lm);
    if (i < 0 || (marks[i].site && !b.solid)) continue;
    const foot = b.from === undefined ? Math.min(ground[i] + marks[i].skirt, low[i] - 0.5) : ground[i] + b.from; // (`from`: a deck over a street)
    for (const bx of polygonToBoxes(b.p, b.hl)) P.addStaticBox(bx[0], foot, bx[2], ground[i] + (b.h || 10), bx[1], bx[3], 1);
  }
}

/**
 * The distance-loaded landmarks of a clustered set (`lazy`, the header): marks [{ id, x, z (world), y (the ground), r,
 * lazy }]. update(cam, camera, height) every world update; prewarm(x, z): what a place needs, loaded whole; pending: how
 * many are on their way. options: ClusterLODBatch's. trim(group): the CPU arrays, once uploaded. shadows(box): new casters.
 */
export function lazyLandmarks(set, marks, { scene, renderer = null, options = {}, trim = null, shadows = null, now = () => performance.now() }) {
  const list = marks.map((m) => ({ ...m, range: m.lazy + m.r, batch: null, job: null, retry: 0, ms: 0, msMax: 0 }));
  const away = (m, x, z) => Math.hypot(m.x - x, m.z - z);
  let busy = null; // the landmark being loaded and what is left to do: { m, work (a generator), done }

  // the steps on the main thread once the file is parsed: its new pictures to the GPU one a step, its corners, the scene
  function* build(m, mark) {
    const maps = new Set(mark.fresh.flatMap((t) => [t.map, t.normalMap, t.roughnessMap, t.metalnessMap, t.aoMap]));
    maps.delete(null);
    if (renderer) for (const t of maps) { renderer.initTexture(t); yield 'frame'; }
    const batch = new ClusterLODBatch(options);
    batch.add(mark.lod, new THREE.Matrix4().makeTranslation(m.x, m.y, m.z));
    yield* batch.steps();
    batch.group.name = `landmark-${m.id}`;
    if (trim) trim(batch.group);
    batch.group.visible = false; // until its first cut is chosen
    scene.add(batch.group);
    m.batch = batch;
    if (shadows) shadows(new THREE.Box3(new THREE.Vector3(m.x - m.r, m.y - 50, m.z - m.r), new THREE.Vector3(m.x + m.r, m.y + m.h, m.z + m.r)));
  }
  // the job of one landmark: its file, then its steps, done by update() a few ms a frame (whole: at once)
  function load(m) {
    m.job ||= set.read(m.id).then(async (mark) => { if (set.light) await set.light(mark.fresh); return mark; }).then((mark) => new Promise((done, fail) => { m.work = { steps: build(m, mark), done, fail }; if (m.whole) step(m, Infinity); }))
      .catch((e) => { m.work = m.job = null; m.retry = now() + LAZY_RETRY; console.warn(`[landmarks] ${m.id} did not load`, e); });
    return m.job;
  }
  function step(m, budget) {
    const t0 = now(), { steps, done, fail } = m.work;
    try {
      for (;;) {
        const s = steps.next();
        if (s.done) { m.work = null; done(); break; }
        if (budget !== Infinity && (s.value === 'frame' || now() - t0 > budget)) break;
      }
    } catch (e) { m.work = null; fail(e); }
    const ms = now() - t0;
    m.ms += ms; m.msMax = Math.max(m.msMax, ms);
  }
  return {
    marks: list,
    get pending() { return list.filter((m) => m.job && !m.batch).length; },
    /** Load what stands within its range of (x, z) now, without waiting for frames; resolves when it is in the scene. */
    prewarm(x, z) {
      return Promise.all(list.filter((m) => !m.batch && away(m, x, z) < m.range).map((m) => { m.whole = true; if (m.work) step(m, Infinity); return load(m); }));
    },
    update(cam, camera, height) {
      if (busy && (busy.batch || !busy.job)) busy = null;
      if (!busy) { // the nearest one in range
        const t = now();
        for (const m of list) if (!m.batch && t >= m.retry && away(m, cam.x, cam.z) < m.range && (!busy || away(m, cam.x, cam.z) - m.r < away(busy, cam.x, cam.z) - busy.r)) busy = m;
        if (busy) load(busy);
      } else if (busy.work) step(busy, LAZY_MS);
      for (const m of list) if (m.batch) {
        m.batch.group.visible = away(m, cam.x, cam.z) < m.range * LAZY_OUT;
        if (m.batch.group.visible && camera) m.batch.update(camera, height);
      }
    },
  };
}

/** A level's meshes (of one material; null: all, positions only) as one float geometry (the files are quantized). */
function levelGeometry(node, material) {
  const parts = [], keys = material ? ['position', 'normal', 'uv', 'color'] : ['position'];
  node.updateMatrixWorld(true);
  node.traverse((o) => {
    if (!o.isMesh || (material && o.material !== material)) return;
    const g = new THREE.BufferGeometry();
    for (const k of keys) {
      const a = o.geometry.attributes[k], n = a.itemSize, f = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); // denormalized
      g.setAttribute(k, new THREE.BufferAttribute(f, n));
    }
    g.setIndex(Array.from(o.geometry.index.array));
    parts.push(g.applyMatrix4(o.matrixWorld));
  });
  return parts.length ? mergeGeometries(parts) : null;
}

/**
 * For the city kit: the manifest now (its map step), the models loading beside the map. prepare(prev) wraps the
 * city's own map.prepare; place(game) after the world loaded: the batches, the colliders, the level switch.
 */
export async function cityLandmarks(base, game) {
  const q = new URLSearchParams(location.search);
  const set = await loadLandmarks(base, { anisotropy: game.S.textures.anisotropy, clusters: !q.has('noclod'), dense: game.desk && !q.has('nodense'), phone: !game.desk });
  const { manifest } = set, SW = manifest.switch || { mid: 400, far: 1200 }, HYST = 0.025;
  return {
    manifest,
    prepare: (prev) => (map) => {
      const m = prev ? prev(map) : map;
      console.info(`[landmarks] records claimed: ${Object.entries(claimLandmarks(m, manifest)).map(([k, n]) => `${k} ${n}`).join(', ')}`);
      return m;
    },
    claim: (map) => claimLandmarks(map, manifest), // again, on a map that has grown since prepare
    async place({ world, scene, desk }) {
      const marks = await set.marks, o = world.offset, lods = desk ? LODS : LODS.slice(1);
      const facade = world.mat && world.mat.facade && world.mat.facade.userData.uniforms;
      const lit = await lightLandmarks(set, base, facade || {}); // New York, Miami: windows lit with the city's
      const at0 = (x, z) => world.getGroundHeight(x, z), hills = !!(world.net && world.net.hilly);
      const rings = marks.map((m) => outlines(world, m).map((b) => b.p)), stand = marks.map((m, i) => (hills && standOn(rings[i], at0, m.entrance && [m.entrance[0] - o.x, m.entrance[1] - o.z])) || { y: at0(m.x - o.x, m.z - o.z), low: Infinity });
      const ground = stand.map((q) => q.y), low = stand.map((q) => q.low);
      if (hills) { // on a slope: a foundation where the ground falls away under the walls
        const pos = [], nor = [];
        marks.forEach((m, i) => { const reach = m.skirt < -1 ? -m.skirt - 0.5 : 0.1; if (ground[i] - low[i] > reach) foundation(rings[i], ground[i], at0, reach, pos, nor); });
        if (pos.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
          const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'landmark-foundation', color: 0x85817a, roughness: 0.93 }));
          mesh.name = 'landmark-foundations'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
          scene.add(mesh);
        }
      }
      const at = marks.map(({ id, x, z }) => ({ id, x, z })); // the parsed files are let go
      // the boards of its shop fronts (landmarks.json `signs`: [x, y, z, nx, nz, w, h, kind, the brand it asks for] from its origin)
      const hang = (signs) => { at.forEach((m, i) => { const S = manifest.landmarks[m.id].signs; if (S) signs.add(`landmark:${m.id}`, S.map(([x, y, z, nx, nz, w, h, kind, wants]) => ({ x: m.x - o.x + x, y: ground[i] + y, z: m.z - o.z + z, nx, nz, w, h, kind, wants }))); }); };
      if (set.clustered) { // cluster LOD: one batch over every landmark, its cut chosen every world update
        const options = { threshold: (game.S.lod && game.S.lod.error) || (desk ? 2 : 1.5), shadow: desk }, batch = new ClusterLODBatch(options);
        marks.forEach((m, i) => { if (m.lod) batch.add(m.lod, new THREE.Matrix4().makeTranslation(m.x - o.x, ground[i], m.z - o.z)); });
        const group = batch.build(), size = new THREE.Vector2(), eye = new THREE.Vector3();
        group.name = 'landmarks';
        if (!q.has('keepcpu')) releaseStaticGeometry(group); // (the index buffers are rewritten and stay)
        scene.add(group);
        addColliders(world, marks, ground, low);
        set.marks = null;
        const far = marks.map((m, i) => ({ id: m.id, x: m.x - o.x, y: ground[i], z: m.z - o.z, r: m.r, h: m.h, lazy: m.lazy })).filter((m) => m.lazy);
        marks.length = 0; // (hang's closure lives as long as the game: the parsed models, 8 MB of Atlanta's, would with it)
        const lazy = far.length ? lazyLandmarks(set, far, { scene, renderer: world.renderer, options, trim: q.has('keepcpu') ? null : releaseStaticGeometry,
          shadows: (box) => world.atmo.shadowCache && world.atmo.shadowCache.invalidate('landmarks', box) }) : null;
        if (lazy) loadJob(lazy.prewarm(0, 0)); // the start (the world's origin) beside one: under the loading screen
        const plugin = world.landmarks = {
          name: 'landmarks', group, marks: at, clusters: batch, lazy,
          get pending() { return lazy ? lazy.pending : 0; },
          prewarm: (x, z) => lazy && lazy.prewarm(x, z),
          hang,
          update() {
            const cam = world.atmo.camera;
            if (lit && !facade) lit.uNight.value = world.atmo.windowGlow;
            if (!cam) return;
            cam.updateMatrixWorld();
            const height = world.renderer.getDrawingBufferSize(size).y;
            batch.update(cam, height);
            if (lazy) lazy.update(cam.getWorldPosition(eye), cam, height);
          },
          levels: () => Object.fromEntries(at.map((m) => { const l = lazy && lazy.marks.find((q) => q.id === m.id); return [m.id, l && !l.batch ? 'away' : 'clusters']; })),
        };
        world.plugins.push(plugin);
        return plugin;
      }
      const group = new THREE.Group();
      group.name = 'landmarks';
      // one mesh per tile holding every level of every landmark that uses it, in world coordinates; the index buffer
      // holds only the levels shown (rewritten when one changes), so a tile is one draw call (three's BatchedMesh is one
      // call per instance where WEBGL_multi_draw is missing, as in Chrome on Metal). The tile meshes cast no shadow:
      // one more mesh (positions only, every tile) casts for all of them and draws nothing in camera passes
      const meshes = [];
      const tile = (mat, name, cast = false) => { // cast: every tile's positions (levelGeometry with no material)
        const parts = marks.flatMap((m, i) => lods.map((lod) => [i, lod, levelGeometry(m.levels[lod], cast ? null : mat)]).filter(([, , g]) => g));
        if (!parts.length) return null;
        const geo = mergeGeometries(parts.map(([i, , g]) => g.translate(marks[i].x - o.x, ground[i], marks[i].z - o.z)));
        let start = 0;
        const ranges = parts.map(([i, lod, g]) => {
          g.computeBoundingSphere();
          const r = { i, lod, start, count: g.index.count, sphere: g.boundingSphere };
          start += r.count; g.dispose();
          return r;
        });
        // the index is rewritten at run time: dynamic, so a heap trim of the scene (render/Memory.js) keeps its array
        geo.index.setUsage(THREE.DynamicDrawUsage);
        const src = geo.index.array.slice(), mesh = new THREE.Mesh(geo, mat);
        mesh.name = name; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
        mesh.userData.show = (level) => { // write the shown levels' triangles to the front of the index, bound them
          const dst = geo.index.array, sp = geo.boundingSphere || (geo.boundingSphere = new THREE.Sphere());
          let n = 0; sp.makeEmpty();
          for (const r of ranges) if (level[r.i] === r.lod) { dst.set(src.subarray(r.start, r.start + r.count), n); n += r.count; sp.union(r.sphere); }
          geo.setDrawRange(0, n); geo.index.clearUpdateRanges(); geo.index.addUpdateRange(0, n); geo.index.needsUpdate = true;
          mesh.visible = n > 0;
        };
        meshes.push(mesh); group.add(mesh);
        return mesh;
      };
      for (const mat of Object.values(set.materials)) tile(mat, `landmarks-${mat.name}`);
      const caster = desk && tile(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 'landmarks-shadow', true);
      if (caster) {
        caster.castShadow = true; caster.receiveShadow = false;
        // onBeforeRender runs in camera passes only (a shadow pass calls onBeforeShadow): there it draws nothing
        let keep = 0;
        caster.onBeforeRender = (r, sc, cam, geo) => { keep = geo.drawRange.count; geo.drawRange.count = 0; };
        caster.onAfterRender = (r, sc, cam, geo) => { geo.drawRange.count = keep; };
      }
      scene.add(group);
      addColliders(world, marks, ground, low);
      // the level switch: a distance a landmark per update
      const level = marks.map(() => null);
      for (const m of meshes) m.userData.show(level); // nothing shown before the first update
      const show = (i, lod) => {
        if (lod === 'near' && !desk) lod = 'mid';
        if (level[i] === lod) return false;
        level[i] = lod;
        return true;
      };
      const pick = (cur, d) => {
        const up = (t) => t * (1 + HYST), down = (t) => t * (1 - HYST);
        if (cur === 'near') return d > up(SW.mid) ? (d > up(SW.far) ? 'far' : 'mid') : 'near';
        if (cur === 'mid') return d < down(SW.mid) ? 'near' : d > up(SW.far) ? 'far' : 'mid';
        return d < down(SW.far) ? (d < down(SW.mid) ? 'near' : 'mid') : 'far';
      };
      set.marks = null;
      const plugin = world.landmarks = {
        name: 'landmarks', group, marks: at, clusters: null,
        update(dt, cam) {
          if (lit && !facade) lit.uNight.value = world.atmo.windowGlow;
          let changed = false;
          for (let i = 0; i < at.length; i++) changed = show(i, pick(level[i], Math.hypot(cam.x - (at[i].x - o.x), cam.z - (at[i].z - o.z)))) || changed;
          if (changed) for (const m of meshes) m.userData.show(level);
        },
        hang,
        levels: () => Object.fromEntries(at.map((m, i) => [m.id, level[i]])),
      };
      world.plugins.push(plugin);
      return plugin;
    },
  };
}
