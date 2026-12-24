// Chinatown's gate over Wentworth Avenue south of Cermak Road, in place of the map's plain box (districts.js takes it out):
// four red columns at the kerbs, a lintel with a green and gold frieze between them, tiled roofs in three steps with
// raised corners. One merged mesh, vertex colours; a box collider per column. No lettering.
//   buildGate({ world, physics, scene }) -> the mesh
import * as THREE from 'three';

const AT = { x: -192.1, z: 3328, half: 8.7 }; // bake frame; the columns' line across the street
const RED = [0.52, 0.045, 0.03], GOLD = [0.75, 0.47, 0.1], GREEN = [0.03, 0.25, 0.14], TILE = [0.06, 0.2, 0.13], STONE = [0.6, 0.58, 0.53];

export function buildGate({ world, physics, scene }) {
  const P = [], N = [], C = [], I = [];
  const quad = (a, b, c, d, col) => { // (counter-clockwise from outside)
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, k = P.length / 3;
    for (const p of [a, b, c, d]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); } I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const box = (x, y, z, hx, hy, hz, col) => {
    const [x0, x1, y0, y1, z0, z1] = [x - hx, x + hx, y - hy, y + hy, z - hz, z + hz];
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  };
  // a hipped roof whose eaves curve up to the corners: strips along x, both slopes and the soffit
  const roof = (x, y, w, d, h) => {
    const n = 14, eave = (t) => 0.55 * Math.abs(t) ** 4, at = (i) => (i / n) * 2 - 1;
    for (let i = 0; i < n; i++) {
      const [s, t] = [at(i), at(i + 1)], a = x + s * w, b = x + t * w, ya = y + eave(s), yb = y + eave(t), ra = x + s * (w - d * 0.7), rb = x + t * (w - d * 0.7), top = y + h;
      quad([a, ya, d], [b, yb, d], [rb, top, 0.12], [ra, top, 0.12], TILE); quad([b, yb, -d], [a, ya, -d], [ra, top, -0.12], [rb, top, -0.12], TILE);
      quad([a, ya, -d], [b, yb, -d], [b, yb, d], [a, ya, d], GOLD);
      for (const z of [d, -d]) quad(...(z > 0 ? [[a, ya - 0.16, z], [b, yb - 0.16, z], [b, yb, z], [a, ya, z]] : [[b, yb - 0.16, z], [a, ya - 0.16, z], [a, ya, z], [b, yb, z]]), GOLD);
    }
    for (const s of [-1, 1]) { const e = x + s * w, r = x + s * (w - d * 0.7), q = [[e, y + 0.55, -s * -d], [e, y + 0.55, -s * d], [r, y + h, -s * 0.12], [r, y + h, s * 0.12]]; quad(...q, TILE); }
    box(x, y + h + 0.1, 0, w - d * 0.7, 0.12, 0.16, GOLD); // the ridge
  };
  const { half } = AT, cols = [-half, -half + 3.1, half - 3.1, half];
  // the middle pair stands at the kerbs only where the walk is wide: the street stays open between the outer ones
  const legs = [-half, half];
  for (const x of legs) { box(x, 0.35, 0, 0.62, 0.35, 0.62, STONE); box(x, 3.6, 0, 0.36, 2.95, 0.36, RED); box(x, 6.4, 0, 0.44, 0.12, 0.44, GOLD); }
  box(0, 6.75, 0, half + 0.7, 0.32, 0.3, RED); box(0, 7.55, 0, half + 0.3, 0.48, 0.2, GREEN); box(0, 8.2, 0, half + 0.7, 0.17, 0.34, RED);
  for (let i = -8; i <= 8; i++) for (const z of [0.21, -0.21]) box((i / 8) * (half - 0.4), 7.55, z, 0.3, 0.3, 0.03, i % 2 ? GOLD : RED); // the frieze's panels
  for (let i = -12; i <= 12; i++) box((i / 12) * half, 8.5, 0, 0.13, 0.16, 0.75, i % 2 ? GREEN : GOLD); // brackets under the eaves
  roof(-half + 1.6, 8.62, 2.9, 1.35, 0.95); roof(half - 1.6, 8.62, 2.9, 1.35, 0.95);
  for (const x of [cols[1] + 0.8, cols[2] - 0.8]) box(x, 9.3, 0, 0.26, 0.7, 0.26, RED);
  box(0, 9.25, 0, half - 3.4, 0.5, 0.18, GREEN); roof(0, 9.85, half - 2.2, 1.65, 1.25);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }); mat.name = 'chinatown-gate';
  const m = new THREE.Mesh(g, mat), x = AT.x - world.offset.x, z = AT.z - world.offset.z; m.name = 'chinatown-gate';
  m.position.set(x, Math.max(0, world.getGroundHeight(x, z, 2, 0.3)), z); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m);
  for (const s of legs) physics.addStaticBox({ center: [x + s, 2, z], size: [1.2, 4, 1.2], kind: 2 });
  return m;
}
