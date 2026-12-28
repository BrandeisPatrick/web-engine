// THROWAWAY: the sketches of docs/drives/PLAN.md, drawn into the running game. Not the feature; goes when it is built.
import * as THREE from 'three';
export const ACTS = ['gate', 'candy', 'ice', 'peach', 'forest', 'aurora', 'finale'];
const C = (r, g, b) => new THREE.Color(r, g, b);
function col(act, k, u, i) { // u 0..1 along the arch, i bulb number, k arch in the act
  switch (act) {
    case 'gate': return i % 4 ? C(1, .62, .2) : C(1, .9, .7);
    case 'candy': return Math.floor((i + k * 2) / 4) % 2 ? C(1, .05, .06) : C(1, .86, .8);
    case 'ice': return i % 3 ? C(.18, .5, 1) : C(.75, .92, 1);
    case 'peach': return i % 5 === 0 ? C(1, .8, .55) : C(1, .28 + .25 * (k % 2), .36 - .2 * (k % 2));
    case 'forest': return i % 4 === 0 ? C(1, .75, .2) : C(.12, .9, .3);
    case 'aurora': { const t = (u + k * .2) % 1; return new THREE.Color().setHSL(.45 + .36 * (0.5 - 0.5 * Math.cos(t * 6.283)), .95, .55); }
    default: return i % 3 ? C(1, .78, .5) : C(1, .97, .9);
  }
}
export function sketch(game, path, { from = 280, length = 590, n = 27 } = {}) {
  const w = game.world, o = w.offset, g = new THREE.Group(), sum = [0];
  for (let i = 1; i < path.length; i++) sum.push(sum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const at = (d) => { let i = 1; while (i < sum.length - 1 && sum[i] < d) i++; const a = path[i - 1], b = path[i], t = (d - sum[i - 1]) / (sum[i] - sum[i - 1]); const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: a[0] + (b[0] - a[0]) * t - o.x, z: a[1] + (b[1] - a[1]) * t - o.z, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l }; };
  const gy = (x, z) => w.getGroundHeight(x, z);
  const act = (i) => (i === 0 ? 'gate' : i === n - 1 ? 'finale' : ACTS[1 + Math.floor((i - 1) / 5)]);
  const bulbs = [], pools = [], glow = [];
  for (let i = 0; i < n; i++) {
    const p = at(from + (length * i) / (n - 1)), a = act(i), k = i ? (i - 1) % 5 : 0, big = a === 'gate' || a === 'finale' ? 1.18 : 1;
    const half = 8.3 * big, H = 7.4 * big, rx = -p.uz, rz = p.ux, y0 = gy(p.x, p.z);
    const hoops = a === 'gate' || a === 'finale' ? 3 : 2;
    const mean = new THREE.Color(0, 0, 0); let m = 0;
    for (let h = 0; h < hoops; h++) {
      const N = 84, s = 1 - h * .075, dz = (h - (hoops - 1) / 2) * .5;
      for (let j = 0; j <= N; j++) {
        const u = j / N, th = Math.PI * u; let X = -Math.cos(th) * half * s, Y = Math.pow(Math.sin(th), a === 'ice' ? .9 : .72) * H * s;
        if (a === 'ice') Y *= 1 + .16 * (1 - Math.abs(2 * u - 1)); // pointed
        if (a === 'peach') Y += .28 * Math.abs(Math.sin(u * Math.PI * 9)) * s;
        const c = col(a, k, u, j + h * 2); mean.add(c); m++;
        bulbs.push([p.x + rx * X + p.ux * dz, y0 + Y + .1, p.z + rz * X + p.uz * dz, c, 1]);
      }
    }
    if (a === 'ice') for (let j = 6; j < 40; j += 2) { const u = j / 45, th = Math.PI * u, X = -Math.cos(th) * half, Y = Math.pow(Math.sin(th), .9) * H * (1 + .16 * (1 - Math.abs(2 * u - 1))), L = 3 + (j * 7 % 5); for (let q = 1; q < L; q++) bulbs.push([p.x + rx * X, y0 + Y - q * .33, p.z + rz * X, C(.6, .85, 1), .6]); }
    if (a === 'gate' || a === 'finale' || a === 'candy' && k === 2 || a === 'forest' && k === 2) { // a star on top
      const R = big > 1 ? 1.25 : .8; for (let q = 0; q < 40; q++) { const t = q / 40 * 10, e = Math.floor(t), f = t - e, r1 = e % 2 ? .42 : 1, r2 = e % 2 ? 1 : .42, r = R * (r1 + (r2 - r1) * f), an = (e + f) / 10 * Math.PI * 2; bulbs.push([p.x + rx * Math.sin(an) * r, y0 + H + 1.35 * R + Math.cos(an) * r, p.z + rz * Math.sin(an) * r, C(1, .88, .55), .9]); }
    }
    if (a === 'aurora') for (const sd of [-1, 1]) for (let q = 0; q < 26; q++) { const u = q / 26, X = sd * (half + 1.6 + 1.2 * Math.sin(u * 7 + k)), Y = .3 + u * 5; bulbs.push([p.x + rx * X + p.ux * (q % 7 - 3) * .5, y0 + Y, p.z + rz * X + p.uz * (q % 7 - 3) * .5, col('aurora', k, u, q), .7]); }
    mean.multiplyScalar(1 / m); pools.push({ p, c: mean, half }); glow.push({ p, y0, H, half, c: mean, a });
  }
  const B = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.075, 1), new THREE.MeshBasicMaterial({ fog: false }), bulbs.length), M = new THREE.Matrix4();
  bulbs.forEach(([x, y, z, c, s], i) => { M.makeScale(s, s, s).setPosition(x, y, z); B.setMatrixAt(i, M); B.setColorAt(i, c.clone().multiplyScalar(4.2)); });
  B.frustumCulled = false; g.add(B);
  const tex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(.6, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
  const add = { map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const H2 = new THREE.InstancedMesh(new THREE.PlaneGeometry(.95, .95), new THREE.MeshBasicMaterial(add), bulbs.length); // halo per bulb
  const q = new THREE.Quaternion(), cam = game.camera; H2.frustumCulled = false; g.add(H2);
  const face = () => { cam.updateMatrixWorld(); q.setFromRotationMatrix(cam.matrixWorld); bulbs.forEach(([x, y, z, c, s], i) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)); H2.setMatrixAt(i, M); const dd = cam.position.distanceTo(new THREE.Vector3(x, y, z)); H2.setColorAt(i, c.clone().multiplyScalar(.3 * Math.min(1, Math.max(.12, (dd - 4) / 22)))); }); H2.instanceMatrix.needsUpdate = true; H2.instanceColor.needsUpdate = true; };
  for (const { p, c, half } of pools) { // coloured light on the road, following the ground
    const G = new THREE.PlaneGeometry(half * 2.9, 30, 14, 14), pa = G.attributes.position; for (let i = 0; i < pa.count; i++) { const X = pa.getX(i), D = pa.getY(i), x = p.x - p.uz * X + p.ux * D, z = p.z + p.ux * X + p.uz * D; pa.setXYZ(i, x, gy(x, z) + .07, z); }
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ ...add, color: c.clone().multiplyScalar(.10), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); g.add(m);
  }
  // streaks: the arch mirrored in the wet road, drawn out toward the driver
  const sg = [], sc = [], uv = [], ix = []; for (const { p, half, a } of glow) { const k = glow.findIndex((e) => e.p === p); for (let s = 0; s < 22; s++) { const u = (s + .5) / 22, X = -Math.cos(Math.PI * u) * half * .95, L = 5 + 9 * Math.sin(Math.PI * u), D0 = -1 - 3 * Math.sin(Math.PI * u), W = .34, c = col(a, k % 5, u, s * 4).multiplyScalar(.42), b0 = sg.length / 3; if (Math.abs(X) > 5.6) continue;
    for (let q = 0; q <= 6; q++) for (const e of [-1, 1]) { const D = D0 - L * q / 6, x = p.x - p.uz * (X * (1 - .012 * q) + e * W) + p.ux * D, z = p.z + p.ux * (X * (1 - .012 * q) + e * W) + p.uz * D; sg.push(x, gy(x, z) + .09, z); sc.push(c.r, c.g, c.b); uv.push(e * .5 + .5, q / 6); }
    for (let q = 0; q < 6; q++) { const i = b0 + q * 2; ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } } }
  const SG = new THREE.BufferGeometry(); SG.setAttribute('position', new THREE.Float32BufferAttribute(sg, 3)); SG.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); SG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); SG.setIndex(ix);
  const sm = new THREE.Mesh(SG, new THREE.MeshBasicMaterial({ ...add, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6 })); sm.frustumCulled = false; g.add(sm);
  game.scene.add(g); return { group: g, face, at, bulbs: bulbs.length };
}
