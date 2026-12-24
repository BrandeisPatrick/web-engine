// FarBuildings: the city past the streamed building tiles (MapWorld streaming), so it reaches the horizon. Streaming
// builds a building's real geometry only within the tiles' radius of the camera (a phone's 450 m, the desktop's 900 m,
// more for tall tiles); past it the map was empty, and a driver at highway speed watched whole blocks appear ahead.
// Here every streamed building is also a box: its footprint's smallest enclosing rectangle (shrunk to keep the
// footprint's area where it fills less of the rectangle), from its foot to its top, in the colour it shows from far
// away (BuildingBuilder.farColour: its wall set and tint, a curtain wall's glass), drawn with the block material of the
// land past the outline (Shore.js createBlockMaterial: painted windows, roofs darker, lit windows at night). A box is
// hidden (its instance matrix scaled to nothing, a 64-byte upload) while its building's tile is built, which draws
// the building, and shown again when the tile is freed: the boxes stand only where the tiles do not. One InstancedMesh
// per `cell` m square of the map, its instances in tile order (a tile's boxes are one upload range), so a view draws
// the squares it sees: about 10 triangles a building, no shadow.
//
//   const far = new FarBuildings({ cell: 1600 });
//   far.add(id, footprint, [r, g, b] linear, tileKey);  group.add(far.build());
//   far.show(ids, false) when a tile is built, far.show(ids, true) when it is freed;  far.update(darkness)
//   far.counts  { buildings, cells, tris, hidden };  far.farthest(test, x, z)  the farthest box in view (checks)
import * as THREE from 'three';
import { instanceField } from '../render/InstanceField.js';
import { createBlockMaterial } from './Shore.js';
import { visiblePrefix } from '../render/Culling.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0), ZERO = new Float32Array(16);

/** The smallest rectangle round a ring [[x, z], ...] (tried along each edge of its convex hull): [cx, cz, w, d, yaw]. */
export function enclosingRect(ring) {
  const P = ring.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (const p of P) { while (H.length >= 2 && cross(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); }
  for (let i = P.length - 2, t = H.length + 1; i >= 0; i--) { const p = P[i]; while (H.length >= t && cross(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); }
  H.pop();
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of H) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uz, u: (u0 + u1) / 2, v: (v0 + v1) / 2, w: u1 - u0, d: v1 - v0 };
  }
  if (!best) { const p = ring[0]; return [p[0], p[1], 1, 1, 0]; }
  const { ux, uz, u, v } = best;
  // the box's local x along (ux, uz): yaw as Object3D.rotation.y turns local +x to (cos yaw, -sin yaw)
  return [u * ux - v * uz, u * uz + v * ux, best.w, best.d, Math.atan2(-uz, ux)];
}

/** A unit box standing on y = 0, no bottom. */
function boxGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), pos = g.attributes.position, idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) if (![0, 1, 2].every((k) => pos.getY(idx[t + k]) === 0)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  g.setIndex(keep);
  return g;
}

export class FarBuildings {
  /** @param {{ cell?: number, trim?: boolean }} [o]  cell: m, the squares the boxes are drawn in (one InstancedMesh each) */
  constructor({ cell = 1600, trim = false } = {}) {
    this.cell = cell;
    this.trim = trim;
    this.items = [];
    this.meshes = [];
    this.slotMesh = null; this.slotIdx = null; // building id -> mesh index (-1: none), instance
    this.box = null;                            // per box: centre x, y, z, radius (farthest)
    this.group = new THREE.Group(); this.group.name = 'far-buildings';
    this.material = null;
    this.field = null; // inField's
    this.counts = { buildings: 0, cells: 0, tris: 0, hidden: 0 };
  }

  /** A building: id (its index in the map), its footprint (BuildingBuilder.footprint), its colour (linear 0..1), its tile. */
  add(id, fp, rgb, tile = '') {
    if (!fp || !fp.outer || fp.outer.length < 3) return;
    const [cx, cz, w, d, yaw] = enclosingRect(fp.outer), k = Math.sqrt(Math.min(1, Math.max(0.3, fp.area / Math.max(1, w * d))));
    const y0 = fp.base + (fp.mh > 0 ? fp.mh : -1), y1 = fp.base + fp.h;
    this.items.push({ id, cx, cz, w: Math.max(1, w * k), d: Math.max(1, d * k), yaw, y0, h: Math.max(1, y1 - y0), rgb, tile });
  }

  /** The meshes: one InstancedMesh per cell, instances in tile order. Returns the group. */
  build() {
    const geo = boxGeometry(), mat = this.material = createBlockMaterial(), C = this.cell, cells = new Map(), items = this.items;
    for (const it of items) { const k = `${Math.floor(it.cx / C)},${Math.floor(it.cz / C)}`; (cells.get(k) || cells.set(k, []).get(k)).push(it); }
    const tris = geo.index.count / 3, maxId = items.reduce((a, it) => Math.max(a, it.id), -1);
    this.slotMesh = new Int16Array(maxId + 1).fill(-1); this.slotIdx = new Int32Array(maxId + 1);
    const box = this.box = new Float32Array(items.length * 4);
    let b = 0;
    for (const list of cells.values()) {
      list.sort((a, c) => (a.tile < c.tile ? -1 : a.tile > c.tile ? 1 : a.id - c.id));
      const im = new THREE.InstancedMesh(geo, mat, list.length), mi = this.meshes.length;
      im.name = 'far-buildings';
      list.forEach((it, i) => {
        _m.compose(_v.set(it.cx, it.y0, it.cz), _q.setFromAxisAngle(_up, it.yaw), _s.set(it.w, it.h, it.d));
        im.setMatrixAt(i, _m);
        im.setColorAt(i, _c.setRGB(it.rgb[0], it.rgb[1], it.rgb[2]));
        this.slotMesh[it.id] = mi; this.slotIdx[it.id] = i;
        box[b++] = it.cx; box[b++] = it.y0 + it.h / 2; box[b++] = it.cz; box[b++] = Math.hypot(it.w, it.h, it.d) / 2;
      });
      im.computeBoundingSphere(); // from every box, before any is hidden (a hidden one sits at the origin)
      if (this.trim) {
        const n = im.count, bounds = box.subarray(b - n * 4, b);
        im.onBeforeRender = (_r, _s, cam) => { im.count = visiblePrefix(cam, im, bounds, n, 0, im.instanceMatrix.array); };
        im.onAfterRender = () => { im.count = n; };
      }
      im.userData.hidden = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = false; im.receiveShadow = false;
      this.meshes.push(im); this.group.add(im);
      this.counts.tris += tris * list.length;
    }
    this.counts.buildings = items.length; this.counts.cells = cells.size;
    this.items = null;
    return this.group;
  }

  /** The boxes as one draw of those in sight (render/InstanceField.js), before any is hidden; the meshes stay as the list of them. */
  inField(o) { this.field = instanceField(this.meshes, o); }

  /** Show (on) or hide the boxes of these buildings (a tile freed or built): one upload range per mesh touched. */
  show(ids, on) {
    const SM = this.slotMesh, SI = this.slotIdx, touched = new Map();
    if (!SM) return;
    for (const id of ids) {
      const mi = id < SM.length ? SM[id] : -1;
      if (mi < 0) continue;
      const im = this.meshes[mi], i = SI[id], a = im.instanceMatrix.array;
      if ((a[i * 16 + 15] !== 0) === on) continue; // already so
      if (this.field) this.field.show(mi, i, on);
      // Only cells overlapping a resident district need a restore copy.
      if (!on && !im.userData.hidden) im.userData.full = a.slice();
      a.set(on ? im.userData.full.subarray(i * 16, i * 16 + 16) : ZERO, i * 16);
      im.userData.hidden += on ? -1 : 1;
      if (!im.userData.hidden) im.userData.full = null;
      this.counts.hidden += on ? -1 : 1;
      const r = touched.get(im);
      if (!r) touched.set(im, [i, i]); else { if (i < r[0]) r[0] = i; if (i > r[1]) r[1] = i; }
    }
    if (!this.field) for (const [im, [i0, i1]] of touched) {
      const at = im.instanceMatrix;
      at.addUpdateRange(i0 * 16, (i1 - i0 + 1) * 16);
      at.needsUpdate = true;
    }
  }

  /** The farthest box shown that passes test(x, y, z, r) (a view test), in m from (x, z); 0 if none. */
  farthest(test, x, z) {
    const B = this.box;
    let f = 0, k = 0;
    if (!B) return 0;
    for (const im of this.meshes) {
      const a = im.instanceMatrix.array;
      for (let i = 0; i < im.count; i++, k += 4) {
        if (a[i * 16 + 15] === 0) continue; // hidden: its tile is built
        const d = Math.hypot(B[k] - x, B[k + 2] - z);
        if (d > f && test(B[k], B[k + 1], B[k + 2], B[k + 3])) f = d;
      }
    }
    return f;
  }

  /** Per frame: the windows lit at night. */
  update(darkness = 0) { if (this.material) this.material.userData.u.uNight.value = darkness; }
}
