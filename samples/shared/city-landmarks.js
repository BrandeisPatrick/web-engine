// Hand-built landmarks in a city: a folder of .glb models made in Blender (tools/blender/landmarks/ makes Atlanta's
// and Chicago's) standing in for the generated buildings of the map records they replace. The folder holds
// landmarks.json (per landmark: its file, the node of each level, its origin [x, z] in the map's bake frame, height,
// footprint_radius and the map record name it `replaces`, or a list of names for a model of several buildings;
// `switch`: where the mid and far levels take over; `tiles`: the repeating pictures), the models (meshopt, three named
// nodes each: <name> near, <name>.mid, <name>.far, each with its children) and the tile pictures (one glTF material
// per tile, its tints and baked shade in the vertex colour).
//
// A city turns it on with the kit setting `landmarks: '<folder URL>/'` (samples/shared/city-game.js; ?nolandmarks:
// not). The kit imports this file only then, so a city without landmarks loads none of it. What it does:
//   - the map data first (claimLandmarks, in the city's `map.prepare`): every record with the `replaces` name whose
//     centre is within footprint_radius of the origin, and every other record whose centre lies inside one of those
//     records' outlines, is claimed (`_lm`: the building builder skips it, so no generated block and no collider
//     stays inside a model; the records stay in the data, so the corner map, trees and props still see a building)
//   - the models at their origins on the ground, no rotation: one mesh per tile with every level of every landmark
//     (one material per tile across all files and levels: textures loaded once), its index buffer rewritten to the
//     levels shown when one changes; the level follows the camera's distance to the origin (near to `switch.mid`, mid
//     to `switch.far`, far beyond, 2.5 % hysteresis; one distance per landmark per world update, as a MapWorld plugin
//     `landmarks`, so bench poses switch too)
//   - the claimed records' outlines as static colliders (kind 1, as the generated buildings had)
//   - phones (game.desk false): never the near level (not even loaded into the meshes), no shadow casting
//   - shadows: the tile meshes cast none; one positions-only mesh of every tile casts for all (desktop)
//
//   const set = await loadLandmarks(url, { anisotropy });   // manifest now, set.marks: Promise of the parsed models
//   claimLandmarks(map, set.manifest)                        // pure, on city.json in the bake frame (Node: the test)
//   const lm = await cityLandmarks(url, game);  city.map.prepare = lm.prepare(city.map.prepare);  ...  await lm.place(game)
//   game.landmarks.levels() -> { id: 'near' | 'mid' | 'far' }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polygonToBoxes } from '@vibe/engine/physics';
import { pointInRing } from '@vibe/engine/world';

const LODS = ['near', 'mid', 'far'];
const centre = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };

/**
 * Claim the map records each landmark stands for (bake frame, before MapWorld): `_lm = <landmark id>` on every record
 * with its `replaces` name (or one of its names) within footprint_radius of its origin and on every other record
 * whose centre lies inside one of those. Returns { <id>: number of records claimed }.
 */
export function claimLandmarks(map, manifest) {
  const B = map.buildings.filter((b) => b && b.p && b.p.length > 2), out = {};
  for (const [id, L] of Object.entries(manifest.landmarks)) {
    const [ox, oz] = L.origin;
    const names = [].concat(L.replaces.name);
    const own = B.filter((b) => { if (!names.includes(b.n)) return false; const [x, z] = centre(b.p); return Math.hypot(x - ox, z - oz) <= L.footprint_radius; });
    for (const b of B) if (!b._lm && (own.includes(b) || own.some((o) => pointInRing(...centre(b.p), o.p)))) b._lm = id;
    out[id] = B.filter((b) => b._lm === id).length;
  }
  return out;
}

/**
 * Fetch the manifest; set.marks resolves to the parsed models: [{ id, x, z, h, r, scene (the file's), levels: { near, mid, far } (the level
 * nodes with their children), triangles }], their materials shared per tile across the files (one texture each).
 */
export async function loadLandmarks(base, { anisotropy = 1 } = {}) {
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
  const marks = Promise.all(Object.entries(manifest.landmarks).map(async ([id, L]) => {
    const gltf = await loader.loadAsync(base + L.file), levels = {};
    for (const [lod, node] of Object.entries(L.nodes)) levels[lod] = gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(node));
    gltf.scene.traverse((o) => { if (o.isMesh) o.material = materials[o.material.name] ||= o.material; }); // one per tile
    return { id, x: L.origin[0], z: L.origin[1], h: L.height, r: L.footprint_radius, scene: gltf.scene, levels, triangles: L.triangles };
  }));
  return { manifest, marks, materials };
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
  const set = await loadLandmarks(base, { anisotropy: game.S.textures.anisotropy });
  const { manifest } = set, SW = manifest.switch || { mid: 400, far: 1200 }, HYST = 0.025;
  return {
    manifest,
    prepare: (prev) => (map) => {
      const m = prev ? prev(map) : map;
      console.info(`[landmarks] records claimed: ${Object.entries(claimLandmarks(m, manifest)).map(([k, n]) => `${k} ${n}`).join(', ')}`);
      return m;
    },
    async place({ world, scene, desk }) {
      const marks = await set.marks, o = world.offset, lods = desk ? LODS : LODS.slice(1);
      const group = new THREE.Group();
      group.name = 'landmarks';
      // one mesh per tile holding every level of every landmark that uses it, in world coordinates; the index buffer
      // holds only the levels shown (rewritten when one changes), so a tile is one draw call (three's BatchedMesh is one
      // call per instance where WEBGL_multi_draw is missing, as in Chrome on Metal). The tile meshes cast no shadow:
      // one more mesh (positions only, every tile) casts for all of them and draws nothing in camera passes
      const ground = marks.map((m) => world.getGroundHeight(m.x - o.x, m.z - o.z));
      const meshes = [];
      const tile = (mat, name) => {
        const parts = marks.flatMap((m, i) => lods.map((lod) => [i, lod, levelGeometry(m.levels[lod], mat)]).filter(([, , g]) => g));
        if (!parts.length) return null;
        const geo = mergeGeometries(parts.map(([i, , g]) => g.translate(marks[i].x - o.x, ground[i], marks[i].z - o.z)));
        let start = 0;
        const ranges = parts.map(([i, lod, g]) => {
          g.computeBoundingSphere();
          const r = { i, lod, start, count: g.index.count, sphere: g.boundingSphere };
          start += r.count; g.dispose();
          return r;
        });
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
      const caster = desk && tile(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 'landmarks-shadow');
      if (caster) {
        caster.castShadow = true; caster.receiveShadow = false;
        // onBeforeRender runs in camera passes only (a shadow pass calls onBeforeShadow): there it draws nothing
        let keep = 0;
        caster.onBeforeRender = (r, sc, cam, geo) => { keep = geo.drawRange.count; geo.drawRange.count = 0; };
        caster.onAfterRender = (r, sc, cam, geo) => { geo.drawRange.count = keep; };
      }
      scene.add(group);
      // the claimed records' outlines as colliders, from 1 m under the ground to their height
      const P = world.physics;
      for (const b of world.data.buildings) {
        if (!b || !b._lm || !b.p) continue;
        const i = marks.findIndex((m) => m.id === b._lm);
        for (const bx of polygonToBoxes(b.p, b.hl)) P.addStaticBox(bx[0], ground[i] - 1, bx[2], ground[i] + (b.h || 10), bx[1], bx[3], 1);
      }
      // the level switch: six distances per update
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
      const at = marks.map(({ id, x, z }) => ({ id, x, z })); // the parsed files are let go
      set.marks = null;
      const plugin = world.landmarks = {
        name: 'landmarks', group, marks: at,
        update(dt, cam) {
          let changed = false;
          for (let i = 0; i < at.length; i++) changed = show(i, pick(level[i], Math.hypot(cam.x - (at[i].x - o.x), cam.z - (at[i].z - o.z)))) || changed;
          if (changed) for (const m of meshes) m.userData.show(level);
        },
        levels: () => Object.fromEntries(at.map((m, i) => [m.id, level[i]])),
      };
      world.plugins.push(plugin);
      return plugin;
    },
  };
}
