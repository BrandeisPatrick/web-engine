// InstanceSheet: the instances of many parts of a streamed world in one texture, drawn by the numbers a pass wants.
// An instanced mesh draws its first `count` instances, whatever of them shows. Here an instance's numbers (place, size,
// tints: whole texels of four 32-bit floats) lie in a texture, a block of rows for each part (a street's windows, a
// cell's facade pieces), sent once when the part comes; what a pass draws is a list of instance numbers in a small
// second texture, written each frame: hidden, turned-away and far instances cost the GPU nothing, and parts of any
// number are one draw. The JS heap keeps none of the instances' numbers.
//
//   const sheet = new InstanceSheet(renderer, { texels: 5 });
//   const at = sheet.add(floats, n);            // n instances (texels x 4 floats each) -> the first one's number (sent now)
//   sheet.set(at, floats, n);  sheet.remove(at);
//   const list = new InstanceList();            // one per pass that draws other instances
//   list.begin(); list.push(id) or list.span(from, n); list.end();   // -> list.n, list.texture (sent when it changed)
//   the shader: GLSL_SHEET (uSheet, uList), sheetTexel(sheetId(gl_InstanceID + first), k)
import * as THREE from 'three';

const PER_ROW = 256; // instances a row

/** The vertex shader's side: `uSheet` a sheet's texture, `uList` a list's, SHEET_TEXELS its texels an instance. */
export const GLSL_SHEET = (texels) => /* glsl */`
uniform highp sampler2D uSheet; uniform highp usampler2D uList;
int sheetId(int i) { return int(texelFetch(uList, ivec2(i & 1023, i >> 10), 0).r); }
vec4 sheetTexel(int id, int k) { return texelFetch(uSheet, ivec2((id & ${PER_ROW - 1}) * ${texels} + k, id >> 8), 0); }`;

export class InstanceSheet {
  /** @param {THREE.WebGLRenderer} renderer @param {{ texels: number, rows?: number }} o  texels an instance; rows to start with (256 instances each) */
  constructor(renderer, { texels, rows = 64 }) {
    this.renderer = renderer; this.texels = texels;
    this.rows = 0; this.texture = null;
    /** Rows not in use: [first, count], in order. @type {number[][]} */
    this.free = [];
    this.parts = new Map(); // first row -> rows
    this._grow(rows);
  }

  _grow(rows) {
    const old = this.texture, was = this.rows, W = PER_ROW * this.texels;
    const t = new THREE.DataTexture(null, W, rows, THREE.RGBAFormat, THREE.FloatType);
    t.name = 'instance-sheet'; t.source.dataReady = false; t.needsUpdate = true; // (made on the GPU, filled part by part)
    this.renderer.initTexture(t);
    if (old) { this.renderer.copyTextureToTexture(old, t, new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(W, was))); old.dispose(); }
    this.texture = t; this.rows = rows;
    this._release(was, rows - was);
  }

  _release(first, count) {
    const F = this.free;
    let i = 0;
    while (i < F.length && F[i][0] < first) i++;
    F.splice(i, 0, [first, count]);
    if (F[i + 1] && F[i][0] + F[i][1] === F[i + 1][0]) { F[i][1] += F[i + 1][1]; F.splice(i + 1, 1); }
    if (i && F[i - 1][0] + F[i - 1][1] === F[i][0]) { F[i - 1][1] += F[i][1]; F.splice(i, 1); }
  }

  /**
   * A part's instances into free rows. `data` is read now and not kept.
   * @param {Float32Array} data  n x texels x 4 floats  @param {number} n
   * @returns {number} the number of its first instance (the others follow it)
   */
  add(data, n) {
    const need = Math.ceil(n / PER_ROW), F = this.free;
    let i = F.findIndex((f) => f[1] >= need);
    if (i < 0) {
      const last = F[F.length - 1], tail = last && last[0] + last[1] === this.rows ? last[1] : 0;
      let rows = this.rows * 2;
      while (rows - this.rows + tail < need) rows *= 2;
      this._grow(rows);
      i = F.findIndex((f) => f[1] >= need);
    }
    const row = F[i][0];
    if ((F[i][1] -= need)) F[i][0] += need; else F.splice(i, 1);
    this.parts.set(row, need);
    this.set(row * PER_ROW, data, n);
    return row * PER_ROW;
  }

  /** A part's numbers again (as many instances as it was added with, or fewer). */
  set(first, data, n) {
    const W = PER_ROW * this.texels, rows = Math.floor(n / PER_ROW), rest = n % PER_ROW, at = new THREE.Vector2(0, first / PER_ROW), k = rows * W * 4;
    const send = (a, w, h) => { const src = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); this.renderer.copyTextureToTexture(src, this.texture, null, at); src.dispose(); };
    if (rows) send(k === data.length ? data : data.subarray(0, k), W, rows);
    if (rest) { at.y += rows; send(data.subarray(k, k + rest * this.texels * 4), rest * this.texels, 1); }
  }

  remove(first) {
    const row = first / PER_ROW, n = this.parts.get(row);
    if (n === undefined) return;
    this.parts.delete(row); this._release(row, n);
  }

  dispose() { this.texture.dispose(); this.parts.clear(); }
}

/** The instance numbers one pass draws, in a texture sent only when they changed. */
export class InstanceList {
  constructor() { this.n = 0; this._was = 0; this._changed = false; this._ids = new Uint32Array(1024); this.texture = null; this._fit(1); }
  _fit(rows) {
    const ids = new Uint32Array(1024 * rows); ids.set(this._ids.subarray(0, Math.min(this._ids.length, ids.length)));
    if (this.texture) this.texture.dispose();
    this._ids = ids; this.rows = rows;
    this.texture = new THREE.DataTexture(ids, 1024, rows, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    this.texture.internalFormat = 'R32UI'; this.texture.name = 'instance-list'; this.texture.needsUpdate = true;
  }
  /** Room for n numbers. */
  room(n) { let r = this.rows; while (r * 1024 < n) r *= 2; if (r !== this.rows) this._fit(r); }
  begin() { this.n = 0; this._changed = false; }
  /** Instance number `id` at place i (begin() ... end(n)): for a list kept in several runs. */
  put(i, id) { if (this._ids[i] !== id) { this._ids[i] = id; this._changed = true; } }
  push(id) { if (this.n === this._ids.length) this.room(this.n + 1); this.put(this.n++, id); }
  span(from, n) { if (this.n + n > this._ids.length) this.room(this.n + n); const a = this._ids; let i = this.n; for (const e = from + n; from < e; from++, i++) if (a[i] !== from) { a[i] = from; this._changed = true; } this.n = i; }
  end() { if (this._changed) this.texture.needsUpdate = true; }
  /** Sent to the GPU now if it changed, not at the first draw with it. */
  send(renderer) { if (this._sent !== this.texture.version) { this._sent = this.texture.version; renderer.initTexture(this.texture); } }
  dispose() { this.texture.dispose(); }
}
