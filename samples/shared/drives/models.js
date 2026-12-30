// Small purpose-built models with baked vertex colours. One geometry per
// design, including trim, lit windows and highlights. Local forward is -Z.
import * as T from 'three';
const tau = Math.PI * 2;
const metal = 0xb2b8bf, steel = 0x455364, navy = 0x152f49, cream = 0xfff1d2, coral = 0xf05032;

class Model {
  points = []; colours = []; indices = [];
  face(c, light, ...points) {
    const col = new T.Color(c).multiplyScalar(light), n = this.points.length / 3;
    for (const pt of points) { this.points.push(...pt); this.colours.push(col.r, col.g, col.b); }
    this.indices.push(n, n + 1, n + 2);
    if (points.length === 4) this.indices.push(n, n + 2, n + 3);
  }
  box(x, y, z, w, h, d, c, glow = 1) {
    const a = x - w / 2, b = x + w / 2, u = y - h / 2, v = y + h / 2, m = z - d / 2, n = z + d / 2;
    this.face(c, .75 * glow, [a,u,m], [a,v,m], [b,v,m], [b,u,m]);
    this.face(c, .64 * glow, [a,u,n], [a,v,n], [b,v,n], [b,u,n]);
    this.face(c, .91 * glow, [a,u,m], [a,v,m], [a,v,n], [a,u,n]);
    this.face(c, .56 * glow, [b,u,m], [b,v,m], [b,v,n], [b,u,n]);
    this.face(c, 1.18 * glow, [a,v,m], [b,v,m], [b,v,n], [a,v,n]);
    this.face(c, .37 * glow, [a,u,m], [b,u,m], [b,u,n], [a,u,n]);
  }
  // Stack elliptical cross sections [height, radius, depth radius, centre Z].
  round(rings, sides, paint) {
    const at = ([y, r, d = r, z = 0], j) => [Math.sin(tau * j / sides) * r, y, Math.cos(tau * j / sides) * d + z];
    for (let i = 1; i < rings.length; i++) for (let j = 0; j < sides; j++) {
      const a = rings[i - 1], b = rings[i], theta = tau * (j + .5) / sides;
      const [c, light = 1] = typeof paint === 'function' ? paint(i - 1, j) : [paint];
      const shade = (.81 + .32 * Math.sin(theta - .53)) * (a[1] > b[1] ? 1.12 : .87);
      this.face(c, light * shade, at(a, j), at(a, j + 1), at(b, j + 1), at(b, j));
    }
  }
  geometry() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3));
    geo.setIndex(this.indices);
    return geo;
  }
}

// Fill a compact active prefix each frame. Memory.trim leaves the matrix
// buffer intact. Instances that are far behind the driver cost no triangles.
export function instances(scene, name, model, limit, material = null) {
  const mesh = new T.InstancedMesh(model.isBufferGeometry ? model : model.geometry(),
    material || new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), limit);
  const transform = new T.Object3D();
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = name; mesh.count = 0;
  scene.add(mesh);
  function place(p, y, scale = 1, h = p.h, roll = 0, pitch = 0) {
    if (mesh.count === limit) return;
    transform.position.set(p.x, y, p.z);
    transform.scale.setScalar(scale);
    transform.rotation.set(pitch, h, roll, 'YXZ'); transform.updateMatrix();
    mesh.setMatrixAt(mesh.count++, transform.matrix);
  }
  return build => {
    mesh.count = 0;
    build(place);
    mesh.visible = !!mesh.count;
    if (mesh.count) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    return mesh.count;
  };
}

export function balloon(warm) {
  const m = new Model(), accent = warm ? 0xf04a20 : 0x048594, trim = warm ? 0xffb02e : 0x64d8ca;
  m.round([[3,1.7],[5,2.4],[8,4.8],[11,7.2],[14,8.7],[17,9.25],[20,9],[23,7.5],[25,5.3],[26,2],[26.1,0]], 32,
    (i, j) => [i === 0 ? navy : [3, 4, 7].includes(i) ? ((j + i) % 2 ? accent : cream) : j % 4 < 2 ? trim : accent, .9 + .025 * i]);
  m.box(0, .67, 0, 2.42, 1.34, 1.84, 0x925834);
  m.box(0, 1.28, 0, 2.52, .19, 1.97, 0x482d24);
  for (const x of [-1, 1]) for (const z of [-.8, .8]) m.box(x, 2.2, z, .087, 2.4, .08, navy);
  m.round([[2,.16],[2.8,.41],[4,.02]], 8, () => [0xffac33, 3.6]);
  return m;
}

export function lantern() {
  const m = new Model();
  m.round([[-.52,.16],[-.46,.33],[-.27,.46],[0,.51],[.27,.46],[.46,.33],[.52,.17]], 24,
    (i, j) => [j % 2 ? 0xff351b : 0xf71909, (i === 2 || i === 3) ? 3.5 : 1.8]);
  for (const y of [-.54, 0, .54]) {
    const r = y ? .225 : .516;
    m.round([[y - .045, r],[y + .045, r]], 20, () => [0xffab32, 2.1]);
  }
  m.round([[-1.02,.092],[-.63,.034],[-.56,.07]], 8, () => [0xff7615, 2.3]);
  m.box(0, .73, 0, .026, .4, .026, 0x613431);
  return m;
}

export function train() {
  const m = new Model();
  // In the Loop at dusk, the sides reflect the shaded street. A dark
  // window band keeps the lit interior separate from the silver body.
  m.box(0, 1.81, 0, 2.76, 2.69, 14.25, 0x677789);
  m.box(0, .68, 0, 2.77, .39, 14.24, 0x25323e);
  m.box(0, 3.24, 0, 2.4, .22, 13.9, 0x879199);
  m.box(0, 3.43, 0, 1.62, .3, 8.4, steel);
  // Lamps along the running board, seen through the ties from below.
  for (const x of [-1.32, 1.32]) {
    m.box(x, .42, 0, .24, .16, 13.98, 0xffa83e, 2.8);
    for (const z of [-6, -3, 0, 3, 6]) m.box(x * .27, .39, z, .53, .12, 1.13, cream, 3.6);
  }
  for (const z of [-4.55, 4.55]) m.box(0, .31, z, 2.2, .63, 2.47, navy);
  for (const sign of [-1, 1]) {
    m.box(0, 2.14, sign * 7.14, 2.42, 1.12, .1, navy);
    m.box(0, 2.72, sign * 7.23, 1.06, .22, .13, 0xff8724, 3.8);
    for (const x of [-.94, .94]) m.box(x, 1.12, sign * 7.21, .19, .2, .16, cream, 4);
    m.box(sign * 1.39, 1.25, 0, .06, .19, 14.07, 0x1275a0);
    m.box(sign * 1.39, 2.23, 0, .04, 1.18, 14.13, 0x192333);
    m.box(sign * 1.39, 2.95, 0, .04, .07, 14.13, metal);
    for (let j = 0; j < 12; j++) {
      const z = (j - 5.5) * 1.14;
      const door = j === 2 || j === 9;
      if (door) m.box(sign * 1.41, 1.66, z, .08, 2.4, 1.075, steel);
      m.box(sign * 1.45, 2.22, z, .04, .84, door ? .71 : .87, j % 3 ? 0xffca75 : cream, j === 4 || j === 7 ? .38 : 1.1);
      if (door) m.box(sign * 1.48, 1.65, z, .04, 2.37, .065, navy);
    }
  }
  return m;
}

export function kite() {
  const m = new Model();
  const centre = [0,0,-.72], left = [-2.65,0,0], right = [2.65,0,0], top = [0,2,0], end = [0,-3.3,0];
  m.face(0xffb323, 1.2, left, top, centre); m.face(0xf24d36, 1.1, top, right, centre);
  m.face(0x157fb2, .96, right, end, centre); m.face(cream, 1.1, end, left, centre);
  let x = 0;
  for (let i = 0; i < 16; i++) {
    const y = -3.3 - .66 * i, a = 1.2 * Math.sin((i + 1) * .54);
    m.face(i % 2 ? cream : coral, 1.1, [x-.16,y,i*.45], [x+.16,y,i*.45], [a+.15,y-.66,(i+1)*.45], [a-.15,y-.66,(i+1)*.45]);
    x = a;
  }
  return m;
}

export function ferry(liner = false) {
  const m = new Model();
  // Waterline, flared hull, dark glass belts, warm decks and stern wake.
  m.round([[-1.5,1.7,6.3],[.2,2.43,7.9],[1.6,2.7,8.5],[1.79,2.71,8.5],[2,0]], 28,
    i => [i === 0 ? coral : i === 1 ? navy : cream]);
  const floors = liner ? 7 : 2, pitch = liner ? .59 : 1.25;
  for (let j = 0; j < floors; j++) {
    const y = 1.78 + j * pitch, depth = 13.6 - j * .78;
    m.box(0, y + pitch * .48, .56, 4.44, pitch, depth, j < 2 ? 0x7799a5 : 0xe3e5df);
    m.box(0, y + pitch, .56, 4.84, pitch * .22, depth + .29, cream, 1.3);
    const n = liner ? 22 : 8;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      m.box(2.24 * side, y + .53 * pitch, .56 + depth * ((i + .5) / n - .5), .084, .46 * pitch, depth * .69 / n,
        (i + j * 3) % 5 === 0 ? navy : 0xffcd74, 3.3);
    }
    m.box(0, y + pitch * .57, .53 - depth * .5, 3.94, pitch * .55, .1, navy);
  }
  const top = 1.8 + floors * pitch;
  m.box(0, top + .5, 1.9, 1.15, 1.1, 2.13, coral);
  m.box(0, top + 1.12, 1.86, 1.2, .18, 2.17, navy);
  m.box(0, top + .67, -2.76, .08, 1.6, .08, cream);
  if (liner) for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    m.box(2.39 * side, 2.52, i * 1.8 - 4.1, .34, .35, 1.44, 0xff681f, 1.7);
  }
  for (const side of [-1, 1]) m.face(0xb1dcdf, .79, [side*1.7,.07,2], [side*3.2,.05,10], [side*5,.05,21], [side*3.4,.06,13]);
  return m;
}

export function sail(warm) {
  const m = new Model();
  m.round([[-.4,1.03,3.8],[.8,1.6,5.48],[1.04,1.5,5.42],[1.08,0]], 16, i => [i === 1 ? navy : cream]);
  m.box(0, 7, 0, .13, 12.9, .13, metal);
  for (let i = 0; i < 7; i++) {
    const row = j => [2.8 * (1 - j / 7), 2 + 1.56 * j, 3.7 * (1 - j / 7)];
    m.face(i === 2 || i === 4 ? cream : warm ? coral : 0x078ab4, 1.24,
      [0,2 + 1.56*i,0], row(i), row(i + 1), [0,2 + 1.56*(i + 1),0]);
  }
  m.face(cream, 1.34, [0,12.5,-.23], [0,2,-.45], [1.34,1.8,-4.94]);
  m.face(warm ? coral : 0x1385b9, 1.25, [0,13,0], [0,13.5,0], [1,13.35,1.04]);
  return m;
}
