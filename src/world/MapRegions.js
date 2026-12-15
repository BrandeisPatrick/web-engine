// MapRegions: a map as a small index plus region files, so a large map loads by region as the car comes instead of
// as one city.json (tools/split-map.mjs writes them; the format and its sizes: docs/bigmaps/regions.md).
//
// Regions are squares of `index.region` m (1,024: 4 x 4 of the 256 m sectors) in the BAKE frame (x east, z south,
// metres from the map's centre), keyed `${i}_${j}` with i = floor(x / region), j = floor(z / region). A region file
// is a piece of city.json: `i`, `j`, its layers (`buildings`, `roads`, ... as city.json names them) and `ids`, each layer's
// stable ids (the item's index in the city.json layer), as differences (first id, then the step to each next). A road,
// rail, area or building that crosses a border is in each region it touches, under the same id; a point (tree,
// signal, lamp, poi, station) is in the region it stands in. The index holds what a drive needs before any region:
// `map` (city.json's fields that are not layers: centre, bounds, outer, the outline `charted`, parts, starts, ends,
// ground, ...), `layers` (each layer's item count), `global` (shaped as a region, held only here: the main roads,
// motorway, trunk and primary, for far traffic and the corner map, and any feature wider than 3 x 3 regions, which
// every region would otherwise repeat), `regions` ({ key: { n: count per layer,
// b: bytes, gz: gzipped bytes } }, the regions that have a file), `far` (a box per building for the far city,
// FarBuildings.js, compact integer columns) and `frame` (the projection).
//
//   const map = await MapRegions.open(url, load);  load(url) -> the parsed JSON, or a Promise of it (the browser:
//                                                  (u) => fetch(u).then((r) => r.json()); Node: a file read). Region
//                                                  files resolve against the index's folder: <dir>/regions/<key>.json
//   await map.need(x, z, radius)   load every region whose square comes within radius of (x, z) (bake frame), in
//                                  parallel; resolves to the keys it loaded. A region is fetched once (a second call
//                                  while it loads waits for the same fetch)
//   map.near(x, z, radius)         those keys, nearest first;  map.get(key) one region (a Promise)
//   map.drop(key);  map.keepNear(x, z, radius) -> the keys dropped (a load in flight when dropped is let go of)
//   map.assemble(ids?)             what is loaded as city.json gives it: the index's fields, then each layer of the
//                                  global features and the loaded regions, a feature once (by id), in id order. With
//                                  every region loaded it is the city.json, deep-equal; whatever the order regions
//                                  were loaded or dropped in, the same regions give the same result. The items are
//                                  the loader's own objects: prepareMapData shifts in place, so give it a copy
//                                  (structuredClone). `ids`, an object, gets each layer's ids in the same order
//   map.far()                      every building's far box (bake frame) as typed arrays: { n, id, x, z, w, d, yaw,
//                                  y0, h, t, m, types, materials }; id: its index in buildings, (x, z) the centre, w x d
//                                  the box (FarBuildings: its smallest enclosing rectangle shrunk to the footprint's
//                                  area), yaw as Object3D.rotation.y (0 to PI: a half turn is the same box), y0 and h
//                                  its foot above the ground under it (FarBuildings: -1 or the min height) and its
//                                  height, t / m the building's type and material (indices into types / materials,
//                                  0: none), for its colour; whole metres and hundredths of a radian
//   map.loaded  Map key -> region;  map.index  the index

/** A region's side (m) in the bake frame: 4 x 4 sectors of 256 m (ENGINE.md "Sectors"). */
export const REGION = 1024;
/** The index's `format` and `v`. */
export const FORMAT = 'map-regions', VERSION = 1;
/** Far boxes: yaw in hundredths of a radian, 0 to PI; positions and sizes in whole metres, positions from their region's corner. */
export const FAR_YAW = 100;

export const regionKey = (i, j) => `${i}_${j}`;

/** Ids from their differences (the splitter's encoding). */
function undelta(d) {
  const out = new Int32Array(d.length);
  for (let k = 0, v = 0; k < d.length; k++) out[k] = v += d[k];
  return out;
}
const decoded = (r) => ({ ...r, ids: Object.fromEntries(Object.entries(r.ids || {}).map(([L, d]) => [L, undelta(d)])) });

export class MapRegions {
  /**
   * @param {object} index  the parsed index.json
   * @param {{ url?: string, load: (url: string) => any }} o  url: the index's (regions resolve against it); load(url) -> parsed JSON (or a Promise)
   */
  constructor(index, { url = '', load }) {
    if (!index || index.format !== FORMAT || index.v !== VERSION) throw new Error('MapRegions: not a map-regions index (v1)');
    this.index = index;
    this.size = index.region;
    this.base = url.slice(0, url.lastIndexOf('/') + 1);
    this._load = load;
    this.global = decoded(index.global);
    /** @type {Map<string, object>} */
    this.loaded = new Map();
    /** @type {Map<string, Promise<object>>} */
    this.pending = new Map();
  }

  /** Load the index at `url` with `load` (see the constructor). */
  static async open(url, load) { return new MapRegions(await load(url), { url, load }); }

  /** Distance (m) from (x, z) to the square of region `key`. */
  dist(key, x, z) {
    const [i, j] = key.split('_').map(Number), S = this.size;
    return Math.hypot(Math.max(i * S - x, 0, x - (i + 1) * S), Math.max(j * S - z, 0, z - (j + 1) * S));
  }

  /** The keys of the regions (those with a file) whose square comes within `radius` of (x, z), nearest first. */
  near(x, z, radius = 0) {
    const S = this.size, out = [];
    for (let i = Math.floor((x - radius) / S); i <= Math.floor((x + radius) / S); i++) {
      for (let j = Math.floor((z - radius) / S); j <= Math.floor((z + radius) / S); j++) {
        const key = regionKey(i, j);
        if (this.index.regions[key] && this.dist(key, x, z) <= radius) out.push(key);
      }
    }
    return out.sort((a, b) => this.dist(a, x, z) - this.dist(b, x, z) || (a < b ? -1 : 1));
  }

  /** Region `key`, loaded once (a call while it loads gets the same promise). */
  get(key) {
    if (this.loaded.has(key)) return Promise.resolve(this.loaded.get(key));
    let p = this.pending.get(key);
    if (!p) {
      p = Promise.resolve(this._load(`${this.base}regions/${key}.json`)).then((r) => {
        const reg = decoded(r);
        if (this.pending.get(key) === p) { this.pending.delete(key); this.loaded.set(key, reg); }
        return reg;
      }, (e) => { if (this.pending.get(key) === p) this.pending.delete(key); throw e; });
      this.pending.set(key, p);
    }
    return p;
  }

  /** Load the regions within `radius` of (x, z) not loaded yet; resolves to their keys. */
  async need(x, z, radius = 0) {
    const keys = this.near(x, z, radius).filter((k) => !this.loaded.has(k));
    await Promise.all(keys.map((k) => this.get(k)));
    return keys;
  }

  /** Let go of region `key` (or of its load in flight). True when it was loaded. */
  drop(key) {
    this.pending.delete(key);
    return this.loaded.delete(key);
  }

  /** Drop the loaded regions farther than `radius` from (x, z); returns their keys. */
  keepNear(x, z, radius) {
    const out = [...this.loaded.keys()].filter((k) => this.dist(k, x, z) > radius);
    for (const k of out) this.drop(k);
    return out;
  }

  /**
   * What is loaded, as city.json gives it (see the header).
   * @param {object} [ids]  filled with each layer's ids (Int32Array, in the order of its items): a feature's index in
   *        the whole map's layer, what MapWorld keys a building by (its far box, its seed)
   */
  assemble(ids) {
    const out = { ...this.index.map }, parts = [this.global, ...this.loaded.values()];
    for (const [L, n] of Object.entries(this.index.layers)) {
      const slot = new Array(n), items = [], got = [];
      for (const r of parts) {
        const rid = r.ids[L], v = r[L];
        if (rid) for (let q = 0; q < rid.length; q++) if (slot[rid[q]] === undefined) slot[rid[q]] = v[q];
      }
      slot.forEach((it, id) => { items.push(it); got.push(id); }); // in id order, holes skipped
      out[L] = items;
      if (ids) ids[L] = Int32Array.from(got);
    }
    return out;
  }

  /** The far city's boxes (see the header). */
  far() {
    const F = this.index.far, n = F.x.length, S = this.size, f32 = () => new Float32Array(n);
    const o = { n, id: undelta(F.i), x: f32(), z: f32(), w: f32(), d: f32(), yaw: f32(), y0: f32(), h: f32(), t: Uint16Array.from(F.t), m: Uint16Array.from(F.m), types: F.types, materials: F.materials };
    let k = 0;
    for (const [key, count] of Object.entries(F.cells)) {
      const [i, j] = key.split('_').map(Number);
      for (const e = k + count; k < e; k++) {
        o.x[k] = i * S + F.x[k]; o.z[k] = j * S + F.z[k]; o.w[k] = F.w[k]; o.d[k] = F.d[k];
        o.yaw[k] = F.a[k] / FAR_YAW; o.y0[k] = F.y[k]; o.h[k] = F.h[k];
      }
    }
    return o;
  }
}
