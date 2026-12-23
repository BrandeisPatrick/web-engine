// Cluster LOD (tools/cluster-lod.mjs builds, render/ClusterLOD.js draws): two of Atlanta's landmarks (one tessellated
// first) built, written to .glb, read back as the game reads them and drawn by ClusterLODBatch from many cameras.
// Errors and spheres grow up the hierarchy; the finest cut is the model's own triangles once each; at the finest, the
// root and every camera's cut each part of the surface is drawn once (every edge inside the surface has its twin: no
// crack where groups meet, no part drawn twice); the file keeps corners that coincide coinciding; the cut coarsens with
// distance and holds still inside the hysteresis band; the shadow's own cut is coarser and sealed; frustum culling only
// drops clusters; on an atlas of pictures no level's uv runs into the next picture.
// node test/cluster-lod.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { readGlb, levelMesh, tessellate, buildClusterLOD, packClusterLOD, writeClusterGlb, stats } from '../tools/cluster-lod.mjs';
import { ClusterLODBatch } from '../src/render/ClusterLOD.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const dir = new URL('../samples/public/atlanta/landmarks/', import.meta.url);

for (const [name, tess] of [['tower-spire', 0], ['stadium', 1]]) {
  const src = await readGlb(fs.readFileSync(new URL(`${name}.glb`, dir)));
  const mesh = tessellate(levelMesh(src, name), tess), h = buildClusterLOD(mesh), s = stats(h), tag = `${name}${tess ? ' tessellated' : ''}`;
  const packed = packClusterLOD(h), glb = writeClusterGlb(src.json, name, packed, { extras: mesh.extras, lod: {} });
  check(`${tag}: a hierarchy of several levels down to fewer triangles at the roots`, s.levels.length >= 3 && s.triangles.roots < s.triangles.finest / 4, `${s.levels.length} levels, ${s.triangles.finest} -> ${s.triangles.roots} triangles, ${h.clusters.length} clusters, ${Math.round(h.ms)} ms`);
  check(`${tag}: clusters of at most 128 triangles`, h.clusters.every((c) => c.tris.length <= 128 && c.tris.length > 0));

  // read the file back as the game does: per primitive its decoded vertices and index, the table
  const back = await readGlb(glb), { json } = back, x = json.meshes[0].extras.clusterLod, view = json.bufferViews[x.table].extensions.EXT_meshopt_compression;
  const { G, C, M } = { G: x.groups, C: x.clusters, M: x.materials };
  const tableBytes = new Uint8Array(view.count * 4);
  const { MeshoptDecoder } = await import('meshoptimizer');
  const bin = (() => { const b = Buffer.from(glb), jl = b.readUInt32LE(12); return b.subarray(28 + jl); })();
  MeshoptDecoder.decodeGltfBuffer(tableBytes, view.count, 4, bin.subarray(view.byteOffset, view.byteOffset + view.byteLength), view.mode);
  const buf = tableBytes.buffer;
  const lod = { G, C, M, groups: new Float32Array(buf, 0, G * 5), spheres: new Float32Array(buf, G * 20, C * 4), links: new Int32Array(buf, G * 20 + C * 16, C * 2), offsets: new Uint32Array(buf, G * 20 + C * 24, M * (C + 1)) };
  const decoded = [];
  const prims = json.meshes[0].primitives.map((p) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [['position', 'POSITION'], ['normal', 'NORMAL'], ['uv', 'TEXCOORD_0'], ['color', 'COLOR_0']]) g.setAttribute(k, new THREE.BufferAttribute(back.accessor(p.attributes[a]), json.accessors[p.attributes[a]].type === 'VEC4' ? 4 : json.accessors[p.attributes[a]].type === 'VEC2' ? 2 : 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(back.accessor(p.indices)), 1));
    decoded.push(g.attributes.position.array);
    g.setAttribute('position', new THREE.BufferAttribute(packed.prims[json.meshes[0].primitives.indexOf(p)].pos, 3)); // as built: cracks are judged before compression, which the check below covers
    return { geometry: g, material: new THREE.MeshBasicMaterial({ name: `m${p.material}` }) };
  });

  // monotone: a consumer group's error and sphere hold its producers' (and a first-level cluster's own sphere)
  const enclose = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + b[3] <= a[3] * (1 + 1e-4) + 1e-3;
  const grp = (i) => Array.from(lod.groups.subarray(i * 5, i * 5 + 5)), own = (c) => Array.from(lod.spheres.subarray(c * 4, c * 4 + 4));
  let bad = 0;
  for (let c = 0; c < C; c++) {
    const p = lod.links[c * 2], q = lod.links[c * 2 + 1];
    if (q < 0) continue;
    const child = p >= 0 ? grp(p) : [...own(c), 0];
    if (!(grp(q)[4] >= child[4]) || !enclose(grp(q), child)) bad++;
  }
  check(`${tag}: errors and spheres grow up the hierarchy (monotone)`, !bad && Array.from(lod.groups).every(Number.isFinite), `${bad} of ${C} clusters break it`);

  // the cut's triangles in position space (positions welded as decoded, so a border that moved shows)
  const pid = new Map(), id = (a, i) => { const k = `${a[i * 3]},${a[i * 3 + 1]},${a[i * 3 + 2]}`; if (!pid.has(k)) pid.set(k, pid.size); return pid.get(k); };
  const cutOf = (drawn) => {
    const tris = [];
    for (const c of drawn) for (let m = 0; m < M; m++) {
      const pos = prims[m].geometry.attributes.position.array, I = prims[m].geometry.index.array;
      for (let j = lod.offsets[m * (C + 1) + c]; j < lod.offsets[m * (C + 1) + c + 1]; j += 3) tris.push([id(pos, I[j]), id(pos, I[j + 1]), id(pos, I[j + 2]), pos, I[j], I[j + 1], I[j + 2]]);
    }
    return tris;
  };
  const area = (tris) => tris.reduce((sum, [, , , pos, a, b, c]) => { const A = new THREE.Vector3().fromArray(pos, a * 3), B = new THREE.Vector3().fromArray(pos, b * 3), Cc = new THREE.Vector3().fromArray(pos, c * 3); return sum + B.sub(A).cross(Cc.sub(A)).length() / 2; }, 0);
  const edges = (tris) => { const e = new Map(); for (const t of tris) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`, r = e.get(key) || { net: 0, use: 0 }; r.net += a < b ? 1 : -1; r.use++; e.set(key, r); } return e; };
  const all = Array.from({ length: C }, (_, c) => c), finest = cutOf(all.filter((c) => lod.links[c * 2] < 0)), A0 = area(finest), E0 = edges(finest);
  // the surface's own border and non-manifold corners: there an edge may stay open
  const open = new Set();
  for (const [k, r] of E0) if (r.net !== 0 || r.use !== 2) for (const v of k.split(',')) open.add(+v);
  const sealed = (tris) => {
    let cracks = 0;
    for (const [k, r] of edges(tris)) { const [a, b] = k.split(',').map(Number); if (!open.has(a) || !open.has(b)) cracks += r.net !== 0; }
    return { cracks, area: Math.round(area(tris) / A0 * 1000) / 1000 };
  };
  // the finest cut (before the file): the model's own triangles, each once; the file keeps coincident corners coincident
  const tri = (w, t) => { const a = [w[t * 3], w[t * 3 + 1], w[t * 3 + 2]], k = a.indexOf(Math.min(...a)); return `${a[k]},${a[(k + 1) % 3]},${a[(k + 2) % 3]}`; };
  const fine = h.clusters.filter((c) => c.prod < 0).flatMap((c) => c.tris.map((t) => tri(h.tris.w, t))).sort();
  const mine = [];
  for (let t = 0; t < mesh.tri.length; t += 3) if (new Set([0, 1, 2].map((k) => [0, 1, 2].map((c) => mesh.pos[mesh.tri[t + k] * 3 + c]).join())).size === 3) mine.push(tri(mesh.tri, t / 3));
  mine.sort();
  check(`${tag}: the finest cut is the model's own triangles, each once`, fine.length === mine.length && fine.every((k, i) => k === mine[i]), `${fine.length} of ${mine.length}`);
  const same = new Map();
  let moved = 0;
  packed.prims.forEach((p, m) => { const dec = decoded[m]; for (let v = 0; v < p.pos.length / 3; v++) { const k = `${p.pos[v * 3]},${p.pos[v * 3 + 1]},${p.pos[v * 3 + 2]}`, d = `${dec[v * 3]},${dec[v * 3 + 1]},${dec[v * 3 + 2]}`; if (!same.has(k)) same.set(k, d); else if (same.get(k) !== d) moved++; } });
  check(`${tag}: the file keeps corners that coincide coinciding (no crack from compression)`, !moved, `${moved} moved`);
  // (the index codec may rotate a triangle's corners, never its winding or the triangles' order)
  const rot = (I, t) => { const a = [I[t], I[t + 1], I[t + 2]], k = a.indexOf(Math.min(...a)); return `${a[k]},${a[(k + 1) % 3]},${a[(k + 2) % 3]}`; };
  check(`${tag}: the file's index buffers and table read back as built`, packed.prims.every((p, m) => p.index.every((v, i) => i % 3 || rot(p.index, i) === rot(prims[m].geometry.index.array, i))) && Buffer.from(tableBytes).equals(Buffer.from(packed.table)));
  const roots = sealed(cutOf(all.filter((c) => lod.links[c * 2 + 1] < 0)));
  check(`${tag}: the root cut is sealed and drawn once (no edge inside the surface without its twin)`, !roots.cracks, JSON.stringify(roots));

  // the run-time batch from many cameras: its index buffer read back is a sealed cut drawn once
  const batch = new ClusterLODBatch({ threshold: 1, cull: false }), model = { prims, lod };
  batch.add(model); batch.build();
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.5, 4000), rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  const R = Math.max(...Array.from({ length: G }, (_, i) => lod.groups[i * 5 + 3]));
  const drawnNow = () => {
    const tris = [];
    for (const sl of batch.slots) { const I = sl.mesh.geometry.index.array, pos = sl.mesh.geometry.attributes.position.array; for (let j = 0; j < sl.n; j += 3) tris.push([id(pos, I[j]), id(pos, I[j + 1]), id(pos, I[j + 2]), pos, I[j], I[j + 1], I[j + 2]]); }
    return tris;
  };
  let worst = { cracks: 0, area: 1 };
  for (let k = 0; k < 24; k++) {
    const d = R * (0.3 + 12 * rnd() ** 2), a = rnd() * Math.PI * 2;
    cam.position.set(Math.cos(a) * d, 2 + rnd() * R, Math.sin(a) * d); cam.lookAt(0, R * 0.4, 0); cam.updateMatrixWorld();
    batch.threshold = [0.5, 1, 1.5, 4][k % 4];
    batch.update(cam, 1080);
    const r = sealed(drawnNow());
    if (r.cracks > worst.cracks || (!worst.cracks && r.area < worst.area)) worst = { ...r, d: Math.round(d) };
  }
  check(`${tag}: every camera's cut from the batch is sealed and drawn once (24 cameras)`, !worst.cracks, `the smallest area drawn ${worst.area} of the model's at ${worst.d} m`);
  // nearer is finer: the same threshold from 1x and 8x the model's size
  batch.threshold = 1;
  const at = (d) => { cam.position.set(d, R * 0.5, 0); cam.lookAt(0, R * 0.4, 0); cam.updateMatrixWorld(); batch.update(cam, 1080); return batch.stats.triangles; };
  const near = at(R * 1.5), far = at(R * 12), back2 = at(R * 1.5);
  check(`${tag}: the cut coarsens with distance`, near > far * 1.5 && back2 === near, `${near} triangles near, ${far} far`);
  // hysteresis: a step back and forth inside the band changes nothing
  const t1 = at(R * 3), t2 = at(R * 3.04), t3 = at(R * 3);
  check(`${tag}: inside the hysteresis band the cut holds still`, t1 === t3 && batch.stats.uploads === 0, `${t1}, ${t2}, ${t3}`);
  // the shadow's cut: its own, coarser (shadowError x threshold), on welded positions, sealed too
  const lit = new ClusterLODBatch({ threshold: 1, cull: false, shadow: true });
  lit.add(model); lit.build();
  cam.position.set(R * 3, R * 0.5, 0); cam.lookAt(0, R * 0.4, 0); cam.updateMatrixWorld(); lit.update(cam, 1080);
  const cs = lit.caster, CI = cs.mesh.geometry.index.array, CP = cs.mesh.geometry.attributes.position.array, cut = [];
  for (let j = 0; j < cs.n; j += 3) cut.push([id(CP, CI[j]), id(CP, CI[j + 1]), id(CP, CI[j + 2]), CP, CI[j], CI[j + 1], CI[j + 2]]);
  check(`${tag}: the shadow's cut is coarser than the view's and sealed`, !sealed(cut).cracks && cs.n / 3 === lit.stats.casterTriangles && lit.stats.casterTriangles < lit.stats.triangles, `${lit.stats.casterTriangles} triangles cast, ${lit.stats.triangles} drawn, ${CP.length / 3} caster vertices for ${lit.slots.reduce((n, sl) => n + sl.mesh.geometry.attributes.position.count, 0)}`);
  // culling only drops clusters
  const culled = new ClusterLODBatch({ threshold: 1 }), whole = new ClusterLODBatch({ threshold: 1, cull: false }); // fresh: one history
  for (const b of [culled, whole]) { b.add(model); b.build(); }
  cam.position.set(R * 1.2, 2, 0); cam.lookAt(0, R * 0.3, R * 0.9); cam.updateMatrixWorld();
  whole.update(cam, 1080); culled.update(cam, 1080);
  check(`${tag}: frustum culling draws a subset of the cut`, culled.stats.triangles > 0 && culled.stats.triangles < whole.stats.triangles && culled.stats.casterTriangles === 0, `${culled.stats.triangles} of ${whole.stats.triangles}`);
}

{ // Atlanta's shop pictures (windows, striped awnings repeated side by side): every level keeps the uvs the model has
  const src = await readGlb(fs.readFileSync(new URL('little-five-points.glb', dir))), name = 'little-five-points.detail', shops = src.json.materials.findIndex((M) => M.name === 'shops');
  const stray = (options) => {
    const mesh = levelMesh(src, name), n = mesh.mat.length, key = (w) => `${mesh.uv[w * 2].toFixed(3)},${mesh.uv[w * 2 + 1].toFixed(3)}`, own = new Set();
    for (let w = 0; w < n; w++) if (mesh.mat[w] === shops) own.add(key(w));
    buildClusterLOD(mesh, options);
    let out = 0;
    for (let w = n; w < mesh.mat.length; w++) if (mesh.mat[w] === shops && !own.has(key(w))) out++;
    return out;
  };
  const kept = stray({ pictures: [shops] }), welded = stray({});
  check('an atlas of pictures: no level has a corner outside its picture', shops >= 0 && kept === 0 && welded > 0, `${kept} corners, ${welded} when welded by position alone`);
}
process.exit(failures ? 1 : 0);
