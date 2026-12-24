// OcclusionCuller (render/Culling.js): what it hides is hidden. Blocks of buildings (closed rings of walls, some turned),
// boxes and spheres among and inside them, seen from the street and from above: every box or sphere the grid hides is
// behind an opaque wall at every ray of a fine raster through its screen rectangle; a wall seen past its open end or a
// slit between two buildings hides nothing behind it; a box behind the corner two walls share is hidden; what stands
// within `recess` of a wall's face is not; the answers do not change with TAA's jitter; and how long it takes.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OcclusionCuller } from '../src/render/Culling.js';

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const mesh = (walls) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); m.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1e4, -100, -1e4), new THREE.Vector3(1e4, 500, 1e4)); m.userData.occluders = new Float32Array(walls); m.updateMatrixWorld(); return m; };
const ring = (W, cx, cz, hx, hz, a, y0, y1) => {
  const c = Math.cos(a), s = Math.sin(a), P = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
  P.forEach((p, i) => { const q = P[(i + 1) % 4]; W.push(p[0], p[1], q[0], q[1], y0, y1); }); // facing out (z1 - z0, x0 - x1)
};
const renderer = { info: { render: { frame: 0 } }, renderBufferDirect() {} };
const cam = new THREE.PerspectiveCamera(62, 2268 / 1473, 0.3, 4000);
const setup = (walls, o) => { const occ = new OcclusionCuller(o); occ.attach(renderer, cam); occ.add(mesh(walls)); return occ; };
const look = (x, y, z, tx, ty, tz) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); renderer.info.render.frame++; };

// ---- a city: 26 x 26 blocks' buildings, streets 18 m wide
const W = [];
for (let i = -13; i < 13; i++) for (let k = -13; k < 13; k++) for (let q = 0; q < 4; q++) ring(W, i * 82 + (q & 1 ? 16 : -16) + rnd(), k * 82 + (q & 2 ? 16 : -16) + rnd(), 12 + rnd() * 4, 12 + rnd() * 4, q === 3 ? rnd() * 0.3 : 0, -1, 8 + rnd() * rnd() * 90);
const occ = setup(W), F = new Float32Array(W);
const dir = new THREE.Vector3(), inv = new THREE.Matrix4();
// the depth along the view of the nearest front-facing wall on the ray through ndc (X, Y)
const wallDepth = (X, Y, maxD) => {
  dir.set(X, Y, 0.5).applyMatrix4(inv).sub(cam.position);
  const e = cam.position, fwd = -(cam.matrixWorldInverse.elements[2] * dir.x + cam.matrixWorldInverse.elements[6] * dir.y + cam.matrixWorldInverse.elements[10] * dir.z);
  let best = Infinity;
  for (let i = 0; i < F.length; i += 6) {
    const nx = F[i + 3] - F[i + 1], nz = F[i] - F[i + 2], dn = dir.x * nx + dir.z * nz;
    if (dn >= 0) continue;
    const t = ((F[i] - e.x) * nx + (F[i + 1] - e.z) * nz) / dn;
    if (t <= 0 || t * fwd >= best || t * fwd > maxD) continue;
    const x = e.x + t * dir.x, y = e.y + t * dir.y, z = e.z + t * dir.z, l = nx * nx + nz * nz, u = ((x - F[i]) * -nz + (z - F[i + 1]) * nx) / l;
    if (u >= -1e-6 && u <= 1 + 1e-6 && y >= F[i + 4] - 1e-6 && y <= F[i + 5] + 1e-6) best = t * fwd;
  }
  return best;
};
let hidden = 0, tested = 0, rays = 0;
const v = new THREE.Vector3();
for (let s = 0; s < 40; s++) {
  const st = Math.floor(rnd() * 12) - 6, along = (rnd() - 0.5) * 700, up = s % 4 === 3 ? 30 + rnd() * 60 : 1.2 + rnd() * 2;
  if (s & 1) look(st * 82 + 41, up, along, st * 82 + 41 + (rnd() - 0.5) * 120, up - (up > 9 ? 25 : (rnd() - 0.5) * 20), along + 100); else look(along, up, st * 82 + 41, along + 100, up + (rnd() - 0.5) * 20, st * 82 + 41 + (rnd() - 0.5) * 60);
  inv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
  assert.ok(occ.ready(cam));
  for (let b = 0; b < 60; b++) {
    const d = 20 + rnd() * 500; cam.getWorldDirection(dir);
    const x = cam.position.x + dir.x * d + (rnd() - 0.5) * d, z = cam.position.z + dir.z * d + (rnd() - 0.5) * d, y = rnd() * rnd() * 40, r = 0.3 + rnd() * rnd() * 12, ball = b & 1;
    tested++;
    if (!(ball ? occ.hidesSphere(x, y, z, r) : occ.hides(x - r, y - r, z - r * 0.5, x + r, y + r, z + r * 0.5))) continue;
    hidden++;
    for (let k = 0; k < 24; k++) { // points of it: each behind a wall
      const a = rnd() * 6.283, c = 2 * rnd() - 1, q = Math.sqrt(1 - c * c);
      if (ball) v.set(x + r * q * Math.cos(a), y + r * c, z + r * q * Math.sin(a)); else v.set(x + (rnd() < 0.5 ? -r : r), y + (rnd() * 2 - 1) * r, z + (rnd() * 2 - 1) * r * 0.5);
      const D = -v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam);
      if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
      rays++;
      assert.ok(wallDepth(v.x, v.y, D) < D, `view ${s}, object ${b}: a point of it shows`);
    }
  }
}
assert.ok(hidden > tested * 0.3 && rays > 5000, `${hidden} of ${tested} hidden, ${rays} rays`);

// ---- a corner's two walls hide what stands behind it; a slit between two walls does not; near the face; past an end
const box = (o, x, y, z, r) => { o.ready(cam); return o.hides(x - r, y - r, z - r, x + r, y + r, z + r); };
look(0.13, 2, 0.4, 0.13, 2.2, -10);
const L = setup([20, -40, 0, -20, -2, 40, 0, -20, -20, -40, -2, 40]), R = setup([20, -40, 0.1, -20, -2, 40, -0.1, -20, -20, -40, -2, 40]);
for (const o of [L, R]) { o.ready(cam); assert.ok(o.stats.walls === 2, 'both walls face the camera'); }
assert.ok(box(L, 0, 2, -60, 1), 'behind the shared corner: hidden');
assert.ok(!box(R, 0, 2, -60, 1), 'behind a 20 cm slit: drawn');
const one = setup([20, -20, -20, -20, -2, 40]);
assert.ok(!box(one, 0, 2, -20.5, 0.4) && box(one, 0, 2, -23, 0.4), 'within the recess of the face: drawn; deeper: hidden');
assert.ok(!box(one, 0, 2, -18, 0.4) && !box(one, 40, 2, -40, 0.4), 'in front of it, past its end: drawn');
look(0.13, 2, -40, 0.13, 2.2, -10); assert.ok(!box(one, 0, 2, 0, 1), 'a wall seen from behind covers nothing');

// ---- walls of a mesh moved since the last render count from where it stands now; a mesh taken away hides nothing
look(0.13, 2, 0.4, 0.13, 2.2, -10);
{
  const m = mesh([20, -20, -20, -20, -2, 40]), o = new OcclusionCuller(); o.attach(renderer, cam); m.position.z = -100; o.add(m);
  assert.ok(!box(o, 0, 2, -60, 1) && box(o, 0, 2, -140, 1), 'its walls where it was put, before any render');
  o.remove(m); assert.ok(!box(o, 0, 2, -140, 1), 'gone with it');
}

// ---- a jittered lens gives the same answers from the same grid
look(41, 1.6, 0, 41, 6, 100); occ.ready(cam);
const n0 = occ.stats.builds, ask = () => { const a = []; seed = 5; for (let i = 0; i < 400; i++) a.push(box(occ, 41 + (rnd() - 0.5) * 200, 3, 30 + rnd() * 300, 1)); return a; }, a0 = ask();
cam.projectionMatrix.elements[8] += 0.4 / 2268; cam.projectionMatrix.elements[9] -= 0.4 / 1473; renderer.info.render.frame++;
assert.deepEqual(ask(), a0); assert.equal(occ.stats.builds, n0, 'no new grid for a jitter');
cam.updateProjectionMatrix();

// ---- a list kept for its pose goes out of date with the camera, and when hiding is switched off or on; not with a jitter
{
  const { Pose } = await import('../src/render/Culling.js'), q = new Pose(), pl = new Float64Array(24), o = new OcclusionCuller();
  assert.ok(!q.same(cam)); q.set(cam, pl); assert.ok(q.same(cam));
  cam.projectionMatrix.elements[8] += 0.5 / 2268; assert.ok(q.same(cam)); cam.updateProjectionMatrix();
  o.enabled = false; assert.ok(!q.same(cam), 'switched off: made again'); q.set(cam); o.enabled = false; assert.ok(q.same(cam)); o.enabled = true; assert.ok(!q.same(cam), 'and on');
}

// ---- the time (this machine)
let t = performance.now();
for (let i = 0; i < 200; i++) { look(41, 1.6, i * 0.5, 41, 4, 100 + i * 0.5); occ.ready(cam); }
const build = (performance.now() - t) / 200, walls = occ.stats.walls; t = performance.now();
let h = 0;
for (let i = 0; i < 100000; i++) if (occ.hidesSphere((i * 37) % 600 - 300, 2, (i * 91) % 500, 2)) h++;
console.log(`occlusion: ok (${hidden} of ${tested} objects hidden, ${rays} rays; a grid of ${walls} walls ${build.toFixed(2)} ms, a sphere ${((performance.now() - t) * 10).toFixed(0)} ns, ${(h / 1000).toFixed(0)} % hidden)`);
