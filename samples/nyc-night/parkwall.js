// Central Park's wall: rough stone 1.15 m high with a cap, all round the park along the sidewalk's inner edge, open where
// a drive, a transverse road or a path goes in. Laid from the park's outline on the map: each straight stretch of it moves
// inward until it stands clear of the street and its sidewalk. One mesh a few hundred metres long at a time (culled by the
// view), and a box collider every two metres.
import * as THREE from 'three';
import { RBIT } from '@vibe/engine/world';
import { geo } from './geo.js';

const H = 1.15, W = 0.5, STEP = 4, CHUNK = 60; // m; pieces a mesh

const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

/** { world, scene } -> { group, pieces } (pieces 0: the park is not on this map, or on a phone not in the area). */
export function buildParkWall({ world, scene }) {
  const group = new THREE.Group(); group.name = 'park-wall';
  const lawn = geo(world, 40.7812, -73.9665), park = (world.data.parks || []).find((q) => q && q.p && q.p.length > 20 && inside(q.p, lawn.x, lawn.z)); // (on the Great Lawn)
  if (!park) return { group, pieces: 0 };
  const ring = park.p, solid = RBIT.ROAD | RBIT.SIDEWALK, busy = (x, z) => world.raster.any(x, z, W, solid);
  // the ways that cross the outline: [x, z, half the opening]
  const gates = [];
  const box = ring.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  for (const r of world.data.roads) {
    if (!r || !r.p) continue;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const a = r.p[i], b = r.p[i + 1];
      if (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[2] || Math.max(a[1], b[1]) < box[1] || Math.min(a[1], b[1]) > box[3]) continue;
      for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
        const p = ring[j], q = ring[k], rx = b[0] - a[0], rz = b[1] - a[1], sx = q[0] - p[0], sz = q[1] - p[1], den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((p[0] - a[0]) * sz - (p[1] - a[1]) * sx) / den, u = ((p[0] - a[0]) * rz - (p[1] - a[1]) * rx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) gates.push([a[0] + rx * t, a[1] + rz * t, /footway|path|steps|cycleway/.test(r.c) ? 3 : 8]);
      }
    }
  }
  const area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), turn = area > 0 ? 1 : -1;
  const parts = [], body = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz * turn, nz = ux * turn; // (inward)
    // how far in the whole stretch stands: clear of the sidewalk at nine in ten of its points
    let d = 0.4;
    for (; d < 9; d += 0.4) { let bad = 0, n = 0; for (let s = 1; s < L; s += 6) { n++; if (busy(a[0] + ux * s + nx * d, a[1] + uz * s + nz * d)) bad++; } if (bad <= n * 0.1) break; }
    if (d >= 9) continue;
    const n = Math.max(1, Math.round(L / STEP)), l = L / n;
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * l, x = a[0] + ux * s + nx * d, z = a[1] + uz * s + nz * d;
      if (busy(x, z) || busy(x + ux * l * 0.4, z + uz * l * 0.4) || busy(x - ux * l * 0.4, z - uz * l * 0.4) || gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < g[2] + l / 2 + d * 0.5)) continue;
      const y0 = world.getGroundHeight(x - ux * l / 2, z - uz * l / 2), y1 = world.getGroundHeight(x + ux * l / 2, z + uz * l / 2);
      parts.push({ x, z, y: Math.min(y0, y1), h: H + Math.abs(y1 - y0) / 2, l, yaw: Math.atan2(-uz, ux) });
      for (const e of [-0.25, 0.25]) {
        const cx = x + ux * l * e, cz = z + uz * l * e, hx = Math.abs(ux) * l / 4 + Math.abs(nx) * W / 2, hz = Math.abs(uz) * l / 4 + Math.abs(nz) * W / 2;
        world.colliders.add(cx - hx, Math.min(y0, y1) - 0.5, cx + hx, Math.max(y0, y1) + H, cz - hz, cz + hz, 3);
      }
    }
  }
  const stone = new THREE.MeshStandardMaterial({ color: 0x6d675d, roughness: 0.95 });
  stone.onBeforeCompile = (sh) => { // rough blocks: a tone each, dark joints near by
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <project_vertex>', '#include <project_vertex>\nvPw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <color_fragment>', `#include <color_fragment>
      { float row = floor(vPw.y / 0.32), run = dot(vPw.xz, vec2(0.62, 0.79)) / 0.7 + 0.37 * row, tone = fract(sin(dot(vec2(row, floor(run)), vec2(12.9898, 78.233))) * 43758.5453);
        float px = max(fwidth(run) * 0.7, 1e-3), e = min(min(fract(run), 1.0 - fract(run)) * 0.7, min(fract(vPw.y / 0.32), 1.0 - fract(vPw.y / 0.32)) * 0.32);
        diffuseColor.rgb *= 0.7 + 0.5 * tone - 0.35 * (1.0 - smoothstep(0.01, 0.03 + px, e)) * (1.0 - smoothstep(0.02, 0.2, px)); }`);
  };
  stone.customProgramCacheKey = () => 'nyc-park-wall';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (let o = 0; o < parts.length; o += CHUNK) {
    const list = parts.slice(o, o + CHUNK), im = new THREE.InstancedMesh(body, stone, list.length * 2);
    list.forEach((w, i) => {
      q.setFromAxisAngle(up, w.yaw);
      im.setMatrixAt(i * 2, m4.compose(P.set(w.x, w.y - 0.5, w.z), q, S.set(w.l + 0.05, w.h + 0.5 - 0.16, W)));
      im.setMatrixAt(i * 2 + 1, m4.compose(P.set(w.x, w.y + w.h - 0.16, w.z), q, S.set(w.l + 0.05, 0.16, W + 0.16))); // the cap
    });
    im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.name = 'park-wall'; group.add(im);
  }
  scene.add(group);
  return { group, pieces: parts.length };
}
