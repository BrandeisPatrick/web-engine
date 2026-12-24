// StreetPeople: the pedestrians of a MapWorld city (People.js draws them): on the sidewalks round the player by how busy
// each street is, waiting at the signals and crossing on WALK, at the bus shelters, on the benches and café chairs, in twos
// and threes talking, on the phone, with a dog or a pushchair.
//
//   const people = new StreetPeople({ world, kit, place: 'chicago', max: 110, camera, car: () => carInfo });
//   world.plugins.push(people);              // update(dt, cameraPos) once a frame;  scene.add(people.mesh)
//   people.scatter(x, z, seed);              // everyone placed anew round a point (a start, a bench view)
//
// Where they walk. The road network's own sidewalks near the player, cut into walks between junctions: a
// line of points 2 m apart, each in the middle of the free width there (no pole, tree, bench or wall: the colliders; no
// carriageway or building: the ground raster) with that half width. At a walk's end a person goes straight over the
// crossing street, over their own street, round the corner, or back. A crossing with signals is started on WALK alone and
// with time enough to finish; one without is started with no car near. A person on a crossing holds or steps back for a
// car that would reach them.
//
// The rule for cars (the player's and the traffic's): people step clear, aside and away from the car's path, within the
// sidewalk; one a car would still reach is taken out of the scene and walks on somewhere else. Nobody is ever shown being
// hit, and nothing reacts to an impact.
//
// How many: PEOPLE_DENSITY (people per 100 m of sidewalk by place and kind of street, by the hour), at most `max`.
import * as THREE from 'three';
import { RBIT, prep, samplePolyline } from './RoadNetwork.js';
import { mulberry32 } from './geom.js';
import { PeopleCrowd, dressPerson } from './People.js';

/** People per 100 m of sidewalk at midday: beside shops and offices (`main`), larger streets otherwise (`side`), house streets (`home`). */
export const PEOPLE_DENSITY = {
  'new-york': { main: 13, side: 8, home: 3 },
  chicago: { main: 10, side: 6, home: 1.5 },
  miami: { main: 9, side: 4.5, home: 1 },
  atlanta: { main: 7, side: 3, home: 0.7 },
};
const HOURS = [[0, 0.25], [5, 0.12], [7, 0.55], [9, 0.9], [12, 1], [18, 1], [21, 0.75], [24, 0.25]]; // the share of them out by the hour
const OUT = { 'new-york': 0.75, miami: 0.6 }; // the least share at night in a city that stays up
const STEP = 2, WALKABLE = RBIT.SIDEWALK, NO = RBIT.ROAD | RBIT.BUILDING | RBIT.WATER;
const share = (h) => { for (let i = 1; i < HOURS.length; i++) if (h <= HOURS[i][0]) { const [a, x] = HOURS[i - 1], [b, y] = HOURS[i]; return x + ((y - x) * (h - a)) / (b - a); } return 1; };
const headingOf = (dx, dz) => Math.atan2(-dx, -dz);
const turnTo = (a, b, most) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + Math.max(-most, Math.min(most, d)); };
const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sp = new THREE.Sphere(new THREE.Vector3(), 1.3), _q = [];

/** The roads with sidewalks, in arrays of their own: the network lets go of its plan at the world's first update (dropPlan). */
class WalkRoads {
  constructor(net, cell = 96) {
    this.cell = cell; this.grid = new Map(); this.list = [];
    const xz = [], cuts = [];
    for (const R of net.list) {
      const st = R.st;
      if (!st || !st.sidewalk || st.minor || R.bridge || R.filler || !R.pts || R.pts.length < 2) continue;
      const Q = { hw: st.hw, sw: st.sidewalk, base: st.base, name: R.name || (R.r && R.r.n) || '', o: xz.length / 2, n: R.pts.length, c: cuts.length / 2, m: 0 };
      for (const q of [...R.ints, ...(R.xints || [])].sort((a, b) => a.s - b.s)) if (q.r) { cuts.push(q.s, Math.abs(q.r)); Q.m++; }
      const id = this.list.push(Q) - 1, seen = new Set();
      R.pts.forEach((p, i) => {
        xz.push(p[0], p[1]);
        const q = R.pts[i + 1] || p, k = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (cell / 2)) || 1;
        for (let t = 0; t < k; t++) seen.add(this._key(p[0] + ((q[0] - p[0]) * t) / k, p[1] + ((q[1] - p[1]) * t) / k));
      });
      for (const k of seen) { const a = this.grid.get(k); if (a) a.push(id); else this.grid.set(k, [id]); }
    }
    this.xz = Float32Array.from(xz); this.cuts = Float32Array.from(cuts);
  }
  _key(x, z) { return Math.floor(x / this.cell) * 100003 + Math.floor(z / this.cell); }
  pts(R) { const P = []; for (let i = R.o; i < R.o + R.n; i++) P.push([this.xz[i * 2], this.xz[i * 2 + 1]]); return P; }
  /** The roads that come within about r of (x, z). */
  near(x, z, r) {
    const out = new Set(), c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const id of this.grid.get(i * 100003 + j) || []) out.add(this.list[id]);
    return out;
  }
}

export class StreetPeople {
  /**
   * @param {object} o
   * @param {any} o.world  a loaded MapWorld
   * @param {import('./People.js').PeopleKit} o.kit
   * @param {string} [o.place]  PEOPLE_DENSITY and dressPerson's place: 'new-york', 'chicago', 'miami', 'atlanta'
   * @param {(x: number, z: number) => string | null} [o.placeAt]  another place's clothes at a spot (Miami's beach front: 'beach')
   * @param {number} [o.max]  people at most
   * @param {number} [o.radius]  metres round the player they live in
   * @param {number} [o.density]  times PEOPLE_DENSITY
   * @param {THREE.Camera} [o.camera]  newcomers are placed out of its view, or far off
   * @param {() => any} [o.car]  the player's car: { x, z, fx, fz (forward), hl, hw (half length, width), speed }
   * @param {number} [o.seed]
   * @param {object} [o.crowd]  PeopleCrowd's options (levels, shadows)
   */
  constructor({ world, kit, place = 'atlanta', placeAt = null, max = 110, radius = 105, density = 1, camera = null, car = null, seed = 4711, crowd = {} }) {
    this.name = 'people'; this.world = world; this.roads = new WalkRoads(world.net); this.raster = world.raster; this.place = place; this.placeAt = placeAt; this.radius = radius; this.camera = camera; this.car = car;
    this.density = density; this.D = PEOPLE_DENSITY[place] || PEOPLE_DENSITY.atlanta;
    this.max = max; this.kit = kit;
    this.crowd = new PeopleCrowd(kit, { max: Math.ceil(max * 1.15) + 4, ...crowd }); // (a dog is one of the crowd)
    this.mesh = this.crowd.mesh;
    this.rnd = mulberry32(seed);
    this.people = [];
    this._walks = new Map();   // road -> its walks
    this.walks = [];           // those round the player
    this._jobs = []; this._roads = new Set(); this.seats = []; this.stops = [];
    this._at = { x: Infinity, z: Infinity }; this._t = 0; this._clock = 0; this._near = [];
    this.want = 0;
    /** true: they stand still (a bench view while its city streams in). */ this.held = false;
    this.counts = { people: 0, walking: 0, waiting: 0, crossing: 0, sitting: 0, standing: 0, cleared: 0, crossed: 0, signalled: 0 };
  }

  // ================================================================ the walks
  _free(x, z) { // nothing to walk into: no carriageway, building, pole, tree, bench
    if (this.raster.get(x, z) & NO) return false;
    const y = this.world.getGroundHeight(x, z, this._y ?? undefined);
    for (const c of this.world.physics ? this.world.physics.queryColliders(x, z, 0.28, _q) : []) if (c.maxY > y + 0.35 && c.minY < y + 1.7) return false;
    return true;
  }

  /** The walks of road R (both sides, junction to junction): made once, a block's side at a time (_work: a frame has no room for a street's). */
  _walksOf(R) {
    let W = this._walks.get(R);
    if (W) return W;
    this._walks.set(R, W = []);
    const pts0 = this.roads.pts(R), pp = prep(pts0), L = pp.L, { hw, sw } = R, cuts = [];
    if (L < 14) return W;
    for (let i = R.c; i < R.c + R.m; i++) cuts.push([this.roads.cuts[i * 2], this.roads.cuts[i * 2 + 1]]);
    const runs = []; let s0 = 1.5, e0 = null;
    for (const [s, r] of cuts) { const a = s - r - 2.5; if (a - s0 > 8) runs.push([s0, a, e0, s]); s0 = Math.max(s0, s + r + 2.5); e0 = s; }
    if (L - 1.5 - s0 > 8) runs.push([s0, L - 1.5, e0, null]);
    for (const [a, b, ja, jb] of runs) for (const side of [-1, 1]) this._jobs.push(() => {
      const n = Math.max(2, Math.round((b - a) / STEP) + 1), pts = [];
      let shops = 0;
      for (let i = 0; i < n; i++) {
        const s = a + ((b - a) * i) / (n - 1), [x, z, dx, dz] = samplePolyline(pts0, pp, s), nx = -dz * side, nz = dx * side;
        this._y = undefined;
        // the widest free stretch across the walk, preferring its middle
        let best = null, from = NaN;
        const out = hw + sw + 0.6;
        for (let d = hw + 0.55; d <= out + 0.31; d += 0.3) {
          const ok = d <= out && this._free(x + nx * d, z + nz * d) && !!(this.raster.get(x + nx * d, z + nz * d) & (WALKABLE | RBIT.SERVICE | RBIT.SETBACK));
          if (ok && Number.isNaN(from)) from = d;
          if (!ok && !Number.isNaN(from)) { const w = d - 0.3 - from; if (!best || w > best[1] - best[0]) best = [from, d - 0.3]; from = NaN; }
        }
        if (this.raster.any && this.raster.any(x + nx * (out + 3), z + nz * (out + 3), 2.5, RBIT.BUILDING)) shops++;
        pts.push(best ? { x, z, nx, nz, dx, dz, c: (best[0] + best[1]) / 2, w: (best[1] - best[0]) / 2, s } : null);
      }
      // the line smoothed; broken where there is no way through
      let i = 0;
      while (i < n) {
        while (i < n && !pts[i]) i++;
        let j = i; while (j < n && pts[j]) j++;
        if (j - i >= 6) {
          const Q = pts.slice(i, j);
          for (let k = 0; k < 2; k++) for (let m = 1; m < Q.length - 1; m++) { const t = (Q[m - 1].c + 2 * Q[m].c + Q[m + 1].c) / 4; Q[m].c = Math.max(Q[m].c - Q[m].w, Math.min(Q[m].c + Q[m].w, t)); }
          const beach = !!(this.placeAt && this.placeAt(Q[0].x, Q[0].z)), busy = beach || shops > n * 0.5, kind = beach ? 'main' : busy && (/^(primary|secondary|tertiary)/.test(R.base) || shops > n * 0.8) ? 'main' : /^residential|living/.test(R.base) && !busy ? 'home' : 'side';
          W.push({
            R, side, kind, len: (Q.length - 1) * ((b - a) / (n - 1)), step: (b - a) / (n - 1), n: Q.length, dx: Q[0].dx, dz: Q[0].dz,
            x: Float32Array.from(Q, (q) => q.x + q.nx * q.c), z: Float32Array.from(Q, (q) => q.z + q.nz * q.c), nx: Float32Array.from(Q, (q) => q.nx), nz: Float32Array.from(Q, (q) => q.nz), w: Float32Array.from(Q, (q) => Math.max(0.05, q.w)),
            ends: [i === 0 ? ja : null, j === n ? jb : null], sEnd: [Q[0].s, Q[Q.length - 1].s], links: [null, null],
          });
        }
        i = j;
      }
      this._fresh = true;
    });
    return W;
  }

  /** Walks waiting to be laid out: for `ms` milliseconds (at least one), or all. */
  _work(ms = Infinity) {
    const t0 = performance.now(), J = this._jobs;
    while (J.length) { J.shift()(); if (performance.now() - t0 > ms) break; }
    if (this._fresh && (!J.length || ms === Infinity)) { this._fresh = false; this._sums(); }
  }

  /** The walks round (x, z). */
  _gather(x, z) {
    const roads = this.roads.near(x, z, this.radius + 10);
    for (const R of roads) this._walksOf(R);
    this._roads = roads; this._at = { x, z };
    this._sums();
    if (this._walks.size > 1500) { for (const p of this.people) if (p.walk) roads.add(p.walk.R); if (!this._jobs.length) for (const k of this._walks.keys()) if (!roads.has(k)) this._walks.delete(k); }
    // places to sit and to wait for a bus
    const P = this.world.props, near = (q, k) => Math.hypot(q[k ? 'x' : 0] - x, q[k ? 'z' : 2] - z) < this.radius;
    this.seats = ((P && P.seats) || []).filter((q) => near(q, 0)); this.stops = ((P && P.stops) || []).filter((q) => near(q, 1));
  }

  /** The walks in reach, each with its share of the people. */
  _sums() {
    const { x, z } = this._at, r = this.radius + 10;
    this.walks = [];
    let want = 0;
    for (const R of this._roads) for (const w of this._walksOf(R)) {
      const m = w.n >> 1, d = Math.hypot(w.x[m] - x, w.z[m] - z);
      if (d > r + w.len / 2) continue;
      w.k = w.len * this.D[w.kind] * Math.max(0, Math.min(1, (r + w.len / 2 - d) / w.len));
      this.walks.push(w); want += w.k / 100;
    }
    this._sum = this.walks.reduce((a, w) => a + w.k, 0);
    this._base = want;
  }

  /** Where a person can go from a walk's end (0 its start, 1 its end): [{ walk, end, road (a crossing), len, group, sig }]. */
  _links(w, end) {
    if (w.links[end]) return w.links[end];
    const L = [], i = end ? w.n - 1 : 0, x = w.x[i], z = w.z[i], js = w.ends[end];
    const seen = this.roads.near(x, z, 34);
    for (const R of seen) this._walksOf(R);
    if (!this._jobs.length) w.links[end] = L; // (else some of them are still to be laid out)
    for (const R of seen) for (const q of this._walks.get(R) || []) for (const e of [0, 1]) {
      if (q === w && e === end) continue;
      const k = e ? q.n - 1 : 0, dx = q.x[k] - x, dz = q.z[k] - z, d = Math.hypot(dx, dz);
      if (d < 0.3 || d > 36) continue;
      // over which ground: a carriageway (a crossing), or round the corner on the paving
      let road = 0, bad = 0; const n = Math.ceil(d);
      for (let s = 1; s < n; s++) { const b = this.raster.get(x + (dx * s) / n, z + (dz * s) / n); if (b & (RBIT.BUILDING | RBIT.WATER)) bad++; else if (b & RBIT.ROAD) road++; }
      if (bad) continue;
      if (!road) { if (d < 11 && q !== w) L.push({ walk: q, end: e, road: false, len: d, x, z }); continue; }
      const along = Math.abs(dx * w.dx + dz * w.dz) / d, own = R === w.R || (R.name && R.name === w.R.name);
      const over = own && q.side === w.side && along > 0.94 && js !== null; // straight on over the crossing street
      const across = own && R === w.R && q.side !== w.side && along < 0.34 && Math.abs(q.sEnd[e] - w.sEnd[end]) < 5; // over their own street
      if (!over && !across) continue;
      const S = this._signalAt(x + dx / 2, z + dz / 2);
      if (across && !S && w.kind !== 'home' && w.R.hw > 9) continue; // a wide street without signals is not crossed
      // a crossing walks with the traffic going its way
      const group = S ? (Math.abs(dx * S.a[0] + dz * S.a[1]) > Math.abs(dx * S.b[0] + dz * S.b[1]) ? 0 : 1) : 0;
      L.push({ walk: q, end: e, road: true, len: d, x, z, sig: S, group });
    }
    return L;
  }

  _signalAt(x, z) {
    let best = null, bd = 30 * 30;
    for (const s of (this.world.props && this.world.props.signals) || []) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd && s.a) { bd = d; best = s; } }
    return best;
  }

  /** The pedestrian light of a crossing: 0 WALK, 1 don't, 2 flashing. */
  light(link) { const k = link.sig ? link.sig.ped : 0; return link.sig ? (k < 0 ? 1 : link.group === 0 ? Math.floor(k / 3) : k % 3) : 0; }

  // ================================================================ placing
  _seen(x, y, z) { if (!this._view) return false; _sp.center.set(x, y + 1, z); return this._view.intersectsSphere(_sp); }

  /** A spot on a walk by density, dMin to dMax metres from (x, z), out of view or beyond 55 m unless `any`. */
  _spot(x, z, dMin, dMax, any) {
    if (!this.walks.length || !(this._sum > 0)) return null;
    for (let t = 0; t < 30; t++) {
      let k = this.rnd() * this._sum, i = 0;
      while (i < this.walks.length - 1 && (k -= this.walks[i].k) > 0) i++;
      const w = this.walks[i], s = this.rnd() * w.len, q = this._point(w, s), d = Math.hypot(q.x - x, q.z - z);
      if (d < dMin || d > dMax) continue;
      if (t < 20 && this.people.some((o) => o.show && Math.hypot(o.x - q.x, o.z - q.z) < 1.8)) continue; // (room round them)
      if (!any && d < 55 && this._seen(q.x, this.world._groundAt ? this.world._groundAt(q.x, q.z) : 0, q.z)) continue;
      return { walk: w, s, ...q };
    }
    return null;
  }

  _point(w, s) {
    const f = Math.max(0, Math.min(w.n - 1.0001, s / w.step)), i = Math.floor(f), t = f - i;
    const g = (a) => a[i] + (a[i + 1] - a[i]) * t;
    return { x: g(w.x), z: g(w.z), nx: g(w.nx), nz: g(w.nz), w: g(w.w), tx: (w.x[i + 1] - w.x[i]) / w.step, tz: (w.z[i + 1] - w.z[i]) / w.step };
  }

  _look(x, z, o = {}) {
    const hour = this.world.atmo ? this.world.atmo.hours : 14;
    return dressPerson(this.rnd, { place: (this.placeAt && this.placeAt(x, z)) || this.place, hour, parts: this.kit.parts, ...o });
  }

  /** Put p somewhere new round (x, z): on a walk, a seat, at a shelter, or with others talking. */
  _place(p, x, z, dMin, dMax, any = false) {
    const r = this.rnd;
    this._leave(p);
    if (!p.dog && !p.dogOf) {
      const k = r();
      if (k < 0.10 && this.seats && this.seats.length && this._sit(p, x, z, dMin, dMax, any)) return true;
      if (k > 0.10 && k < 0.16 && this.stops && this.stops.length && this._stop(p, x, z, dMin, dMax, any)) return true;
    }
    const q = this._spot(x, z, dMin, dMax, any);
    if (!q) return false;
    p.walk = q.walk; p.s = q.s; p.dir = r() < 0.5 ? 1 : -1; p.lane = 0.15 + 0.75 * r(); p.off = 0; p.link = null;
    p.y = this.world._groundAt ? this.world._groundAt(q.x, q.z) + 0.2 : 0;
    this._dress(p, this._look(q.x, q.z));
    p.state = 'walk'; p.wait = 0;
    const k = r();
    if (!p.look.umbrella && !p.dog && k < 0.09) { p.state = 'stand'; p.clip0 = r() < 0.6 ? 'phone' : 'idle'; p.dir = this._right(q.walk, 1); p.lane = 1; p.wait = 20 + 60 * r(); }
    else if (!p.look.umbrella && !p.dog && k < 0.20 && q.s > 5 && q.s < q.walk.len - 5) this._talk(p, q); // (not on a corner's ramps)
    this._walkClip(p);
    this._stepTo(p, q, true);
    return true;
  }

  _dress(p, look) { p.pace = 0; this.crowd.dress(p, look); }

  /** The clip and the pace of someone walking. */
  _walkClip(p) {
    const L = p.look, C = this.kit.clips, r = this.rnd;
    const name = p.dog ? 'walk_lead' : L.stroller ? 'walk_push' : L.umbrella ? 'walk_umbrella' : L.phone ? 'walk_phone' : L.gait, c = C[name] || C.walk;
    if (!p.pace) p.pace = c.speed * (0.92 + 0.16 * r()) * (L.scale || 1);
    p.walkClip = name;
  }

  _talk(p, q) { // two or three facing each other out of the way
    const n = this.rnd() < 0.7 ? 1 : 2, mates = this.people.filter((o) => o !== p && o.state === 'walk' && !o.dog && !o.dogOf && !o.link && !o.look.umbrella && o.fade < 0.02).slice(0, n);
    const a = headingOf(q.tx, q.tz) + this.rnd() * 0.8, cx = q.x + q.nx * Math.max(0, q.w - 0.45), cz = q.z + q.nz * Math.max(0, q.w - 0.45);
    const all = [p, ...mates];
    if (all.length < 2) { p.state = 'stand'; p.clip0 = 'phone'; p.dir = this._right(q.walk, 1); p.lane = 1; p.wait = 40; return; }
    all.forEach((o, i) => {
      const h = a + (i * 2 * Math.PI) / all.length, R = all.length > 2 ? 0.55 : 0.46;
      if (o !== p) { this._leave(o); this._dress(o, this._look(q.x, q.z)); o.y = p.y; o.lane = 0.5; o.walk = q.walk; o.s = q.s; o.dir = 1; o.link = null; o.off = 0; this._walkClip(o); }
      o.state = 'talk'; o.fix = { x: cx - Math.sin(h) * -R, z: cz - Math.cos(h) * -R, h }; o.clip0 = i === 0 ? 'talk' : 'listen'; o.wait = 25 + 50 * this.rnd(); o.turnT = 4 + 5 * this.rnd();
      o.x = o.fix.x; o.z = o.fix.z; o.heading = h; o.jumped = true; o.fade = 0; o.group = all;
    });
  }

  _sit(p, x, z, dMin, dMax, any) {
    const T = this.seats, r = this.rnd;
    for (let k = 0; k < 6; k++) {
      const q = T[Math.floor(r() * T.length)], side = r() < 0.5 ? 1 : -1, key = `${q[0].toFixed(1)}:${q[2].toFixed(1)}:${side}`, d = Math.hypot(q[0] - x, q[2] - z);
      if (d < dMin || d > dMax || (!any && d < 55 && this._seen(q[0], q[1], q[2])) || this.people.some((o) => o.seat === key)) continue;
      const c = Math.cos(q[3]), s = Math.sin(q[3]), lx = q[4] ? -0.62 * side : 0.42 * side, lz = q[4] ? 0 : 0.03; // local to world: x' = c lx + s lz, z' = -s lx + c lz
      p.fix = { x: q[0] + c * lx + s * lz, z: q[2] - s * lx + c * lz, y: q[1], h: q[4] ? headingOf(c * side, -s * side) : q[3] };
      p.seat = key; p.state = 'sit'; p.walk = null; p.link = null; p.off = 0;
      this._dress(p, this._look(q[0], q[2], { sit: true }));
      p.clip0 = r() < 0.4 ? 'sit_phone' : 'sit'; p.wait = Infinity;
      p.x = p.fix.x; p.z = p.fix.z; p.y = p.fix.y; p.heading = p.fix.h; p.jumped = true;
      return true;
    }
    return false;
  }

  _stop(p, x, z, dMin, dMax, any) {
    const q = this.stops[Math.floor(this.rnd() * this.stops.length)], d = Math.hypot(q.x - x, q.z - z);
    const lane = this.rnd() * 2 * q.hl - q.hl, nx = -q.tz, nz = q.tx; // (n: to the right of the traffic, away from the kerb)
    const px = q.x + q.tx * lane - nx * 1.0, pz = q.z + q.tz * lane - nz * 1.0;
    if (d < dMin || d > dMax || (!any && d < 55 && this._seen(px, 0, pz)) || !this._free(px, pz) || this.people.some((o) => Math.hypot(o.x - px, o.z - pz) < 0.6)) return false;
    p.fix = { x: px, z: pz, h: headingOf(-nx, -nz) + (this.rnd() - 0.5) * 0.9 }; p.state = 'stop'; p.walk = null; p.link = null; p.off = 0;
    this._dress(p, this._look(px, pz));
    p.clip0 = p.look.umbrella ? 'stand_umbrella' : ['wait', 'phone', 'folded', 'idle'][Math.floor(this.rnd() * 4)]; p.wait = Infinity;
    p.x = px; p.z = pz; p.y = this.world.getGroundHeight(px, pz, this.world._groundAt ? this.world._groundAt(px, pz) + 0.6 : undefined); p.heading = p.fix.h; p.jumped = true;
    return true;
  }

  _leave(p) { p.seat = null; p.fix = null; if (p.group) { for (const o of p.group) if (o !== p) { o.group = null; if (o.state === 'talk') o.wait = Math.min(o.wait, 1); } p.group = null; } }

  /** Everyone placed anew round (x, z) (the start, R, a bench view): the same for the same seed. */
  scatter(x, z, seed) {
    if (seed !== undefined) this.rnd = mulberry32(seed);
    this._gather(x, z); this._work(); this._count();
    this._view = null;
    for (const p of this.people) { p.fade = 0; p.k = 0; }
    this._fill(x, z, true);
    for (const p of this.people) { if (!p.dogOf && !this._place(p, x, z, 3, this.radius, true)) p.show = false; }
    for (const p of this.people) { p.fade = p.show ? 1 : 0; p.ta = this.rnd(); }
    this.update(0, null, 0, null, { x, z });
    for (const p of this.people) this._clip(p, true);
  }

  _count() { // how many are out now
    const h = this.world.atmo ? this.world.atmo.hours : 14;
    this.want = Math.min(this.max, Math.round((this._base || 0) * this.density * Math.max(OUT[this.place] || 0, share(h))));
  }

  _fill(x, z, any) {
    let n = 0;
    for (const p of this.people) if (p.show && !p.dogOf) n++;
    while (n < this.want) {
      let p = this.people.find((q) => !q.show && q.fade <= 0 && !q.dogOf);
      const made = !p;
      if (!p) { p = this.crowd.add({ look: this._look(x, z), clip: 'idle' }); if (!p) return; this.people.push(p); p.gone = null; }
      p.show = true;
      if (!this._place(p, x, z, any ? 3 : 25, this.radius, any)) { p.show = false; return; }
      this._company(p, made);
      n++;
      if (!any && n % 4 === 0) return; // a few a frame
    }
    if (n > this.want + 6) { let k = n - this.want; for (const p of this.people) { if (k <= 0) break; if (p.show && !p.dogOf && p.d > 45 && !this._seen(p.x, p.y, p.z)) { this._leave(p); p.show = false; if (p.dog) p.dog.show = false; k--; } } }
  }

  /** Now and then a dog on a lead or a pushchair goes along. */
  _company(p, made) {
    if (!made || p.state !== 'walk' || this.kit.lite || p.look.umbrella || p.look.gait === 'jog') return;
    const k = this.rnd(), h = this.world.atmo ? this.world.atmo.hours : 14;
    if (k < 0.045 && this.kit.parts.has('dog')) {
      const coat = [0x2a1d14, 0x8a6238, 0xc9b08a, 0x1a1714, 0x6e6a64][Math.floor(this.rnd() * 5)], c = new THREE.Color(coat);
      const d = this.crowd.add({ look: { ...p.look, parts: ['dog'], hair: c, accent: new THREE.Color(0xa02c2c), scale: 0.72 + 0.4 * this.rnd(), build: 0 }, clip: 'dog_stand' });
      if (d) { d.dogOf = p; p.dog = d; d.x = p.x; d.z = p.z; d.y = p.y; this.people.push(d); }
    } else if (k < 0.075 && h > 7 && h < 21 && this.kit.parts.has('stroller') && p.look.gait !== 'senior') { p.push = true; this._pushes(p); }
  }

  _pushes(p) { if (!p.push) return; const L = p.look; L.parts = L.parts.filter((n) => !/briefcase|shopper|umbrella|tote/.test(n)).concat('stroller'); L.stroller = true; L.umbrella = false; this._dress(p, L); this._walkClip(p); }

  // ================================================================ the frame
  /** MapWorld plugin hook (dt, camera position, darkness). at: { x, z } in place of the player's car (a bench view). */
  update(dt, cameraPos, darkness, world, at = null) {
    const car = this.car ? this.car() : null, cam = this.camera;
    if (this.held) dt = 0;
    const x = at ? at.x : car ? car.x : cameraPos ? cameraPos.x : 0, z = at ? at.z : car ? car.z : cameraPos ? cameraPos.z : 0;
    if (cam) { cam.updateMatrixWorld(); _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this._view = _fr.setFromProjectionMatrix(_pv); }
    if (Math.hypot(x - this._at.x, z - this._at.z) > 22) this._gather(x, z);
    if (this._jobs.length) this._work(1.2);
    this._t += dt; this._clock += dt;
    if (dt > 0 && this._t > 0.25) { this._t = 0; this._count(); this._fill(x, z, false); this._cars(x, z); }
    dt = Math.min(dt, 0.1);
    const C = this.counts; C.walking = C.waiting = C.crossing = C.sitting = C.standing = 0;
    let shown = 0;
    for (const p of this.people) {
      if (p.dogOf) continue;
      if (!p.show && p.fade <= 0) continue;
      shown++;
      if (dt > 0) this._move(p, dt, x, z, car);
      this._clip(p);
      if (p.link && p.link.on) C.crossing++; else if (p.state === 'sit') C.sitting++; else if (p.state === 'walk') C[p.v > 0.1 ? 'walking' : 'waiting']++; else C.standing++;
    }
    if (dt > 0) for (const p of this.people) if (p.dogOf) this._heel(p, dt);
    C.people = shown;
    // (62 degrees: the city demos' camera; a longer lens brings the levels nearer)
    this.crowd.update(dt, cameraPos || (cam ? cam.position : null), cam && cam.isPerspectiveCamera ? Math.tan((31 * Math.PI) / 180) / Math.tan((cam.fov * Math.PI) / 360) : 1);
  }

  /** The traffic near the player, a few times a second. */
  _cars(x, z) {
    const T = this.world.traffic, N = this._near; N.length = 0;
    if (!T || !T.pose || !T.act) return;
    for (let i = 0; i < T.act.length; i++) {
      if (!T.act[i]) continue;
      const q = i * 6; if (Math.abs(T.pp[q] - x) < this.radius + 40 && Math.abs(T.pp[q + 2] - z) < this.radius + 40) N.push(i);
    }
  }

  /** Whether a moving car of the traffic reaches the segment (ax, az) .. (bx, bz) within `sec` seconds. */
  _coming(ax, az, bx, bz, sec, pad = 1.4) {
    const T = this.world.traffic;
    for (const i of this._near) {
      const q = i * 6, v = T.vel[i * 2], cx = T.pp[q], cz = T.pp[q + 2], yaw = T.pp[q + 3], fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if (Math.abs(v) < 0.4) continue;
      const ex = bx - ax, ez = bz - az, det = fx * -ez + fz * ex; // car + f t = a + e u
      const rx = ax - cx, rz = az - cz;
      if (Math.abs(det) < 1e-3) continue;
      const t = (rx * -ez + rz * ex) / det, u = (fx * rz - fz * rx) / det, l = Math.hypot(ex, ez) || 1;
      if (t > -1.5 && t < Math.abs(v) * sec + 3.2 && u > -pad / l && u < 1 + pad / l) return true;
    }
    return false;
  }

  _move(p, dt, x, z, car) {
    if (!p.show) return;
    const far = Math.hypot(p.x - x, p.z - z);
    if (far > this.radius + 14) { if (!this._place(p, x, z, 25, this.radius)) { p.show = false; p.fade = 0; if (p.dog) p.dog.show = false; return; } p.fade = 0; if (p.push) this._pushes(p); if (p.dog) { p.dog.x = p.x; p.dog.z = p.z; p.dog.y = p.y; p.dog.jumped = true; p.dog.fade = 0; p.dog.show = true; } }
    let v = 0;
    if (p.state === 'walk') {
      if (p.link) v = this._cross(p, dt);
      else {
        v = p.pace;
        // behind someone slower: fall in; someone coming: keep right (the lane)
        for (const o of this.people) if (o !== p && o.show && !o.dogOf && Math.abs(o.x - p.x) < 1.3 && Math.abs(o.z - p.z) < 1.3) { const fx = -Math.sin(p.heading), fz = -Math.cos(p.heading), a = (o.x - p.x) * fx + (o.z - p.z) * fz, l = Math.abs((o.x - p.x) * -fz + (o.z - p.z) * fx); if (a > 0.15 && a < 1.2 && l < 0.42) { if (o.v > 0.2 && Math.cos(o.heading - p.heading) > 0.3) v = Math.min(v, o.v * 0.96); else p.lane = Math.max(-0.95, p.lane - 1.2 * dt); } }
        p.s += v * p.dir * dt;
        if (p.s < 0 || p.s > p.walk.len) { p.s = Math.max(0, Math.min(p.walk.len, p.s)); this._atEnd(p); }
      }
      if (!p.link) this._stepTo(p, this._point(p.walk, p.s), false, dt, v);
    } else {
      p.wait -= dt;
      if (p.state === 'talk') { p.turnT -= dt; if (p.turnT < 0 && p.group) { p.turnT = 4 + 6 * this.rnd(); if (p.clip0 === 'talk') { const o = p.group[Math.floor(this.rnd() * p.group.length)]; if (o !== p) { p.clip0 = 'listen'; o.clip0 = 'talk'; o.turnT = 4 + 6 * this.rnd(); } } } }
      if (p.fix) { if (p.state !== 'sit') p.heading = turnTo(p.heading, p.fix.h, 2.5 * dt); this._hold(p, p.fix.x, p.fix.z, dt); }
      else if (p.walk) { const q = this._point(p.walk, p.s); this._hold(p, q.x + q.nx * q.w * 0.8, q.z + q.nz * q.w * 0.8, dt); p.heading = turnTo(p.heading, headingOf(-q.nx, -q.nz), 2.5 * dt); }
      if (p.wait <= 0 && p.walk) { const g = p.group; this._leave(p); p.state = 'walk'; p.pace = 0; this._walkClip(p); void g; }
    }
    p.v = v;
    if (car) this._clear(p, car, dt);
    if (p.link && p.link.on) for (const i of this._near) { const T = this.world.traffic, q = i * 6; if (Math.abs(T.pp[q] - p.x) < 4 && Math.abs(T.pp[q + 2] - p.z) < 4) { const yaw = T.pp[q + 3], fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = p.x - T.pp[q], rz = p.z - T.pp[q + 2]; if (Math.abs(rx * fx + rz * fz) < 2.9 && Math.abs(rx * -fz + rz * fx) < 1.25) { this._away(p, p.x, p.z); break; } } }
  }

  /** At a walk's end: choose where to go on. */
  _atEnd(p) {
    const end = p.dir > 0 ? 1 : 0, L = this._links(p.walk, end), r = this.rnd;
    let sum = 0.12; for (const l of L) sum += l.k = l.road ? (l.walk.R === p.walk.R && l.walk.side !== p.walk.side ? 0.5 : 1.6) : 0.7;
    let k = r() * sum;
    for (const l of L) if ((k -= l.k) < 0) { p.link = { ...l, s: 0, on: !l.road, wait: 0, x: p.x, z: p.z, hold: 0 }; const q = this._entry(p, l); p.link.tx = q.x; p.link.tz = q.z; p.link.len = Math.max(0.2, Math.hypot(q.x - p.x, q.z - p.z)); if (l.road) p.link.side = (r() - 0.5) * 1.6; return; }
    p.dir = -p.dir; p.lane = 0.15 + 0.75 * r();
  }

  _entry(p, l) { const q = this._point(l.walk, l.end ? l.walk.len : 0), dir = l.end ? -1 : 1, side = p.lane * q.w * 0.8 * this._right(l.walk, dir); return { x: q.x + q.nx * side, z: q.z + q.nz * side }; }
  /** Which way along a walk's normal is the walker's right hand. */
  _right(w, dir) { return (-w.dz * w.nx[0] + w.dx * w.nz[0]) * dir > 0 ? 1 : -1; }

  /** Over a crossing or round a corner; returns the speed walked at. */
  _cross(p, dt) {
    const l = p.link, dx = (l.tx - l.x) / l.len, dz = (l.tz - l.z) / l.len;
    let v = p.pace;
    if (l.road && !l.on) { // at the kerb
      l.wait += dt;
      const need = l.len / Math.max(1.2, p.pace);
      const go = l.sig ? this.light(l) === 0 && l.sig.state !== undefined && need < 15.5 : l.wait > 0.6;
      p.heading = turnTo(p.heading, headingOf(dx, dz), 3 * dt);
      this._settle(p, dt);
      if (go && !this._coming(l.x, l.z, l.tx, l.tz, l.sig ? 1.2 : need + 0.5)) { l.on = true; this.counts.crossed++; if (l.sig) this.counts.signalled++; } else if (l.wait > (l.sig ? 60 : 14)) { p.link = null; p.dir = -p.dir; }
      return 0;
    }
    if (l.road) {
      v = Math.max(v, 1.25);
      if (l.sig && this.light(l) !== 0) v = Math.max(v, Math.min(2.2, (l.len - l.s) / 4)); // the light is going: hurry
      // a car about to pass just ahead: hold (once under way in its lane, go on)
      const ax = l.x + dx * (l.s + 0.6), az = l.z + dz * (l.s + 0.6);
      if (l.hold < 6 && this._coming(ax, az, ax + dx * 2.6, az + dz * 2.6, 1.6, 0.4)) { l.hold += dt; v = 0; }
    }
    l.s += v * dt;
    if (l.s >= l.len) { const w = l.walk; p.walk = w; p.dir = l.end ? -1 : 1; p.s = l.end ? w.len : 0; p.link = null; p.heading = turnTo(p.heading, headingOf(dx, dz), 1); return v; }
    p.x = l.x + dx * l.s - dz * p.off; p.z = l.z + dz * l.s + dx * p.off;
    p.heading = turnTo(p.heading, headingOf(dx, dz), 5 * dt);
    this._settle(p, dt);
    return v;
  }

  /** Stand p on walk point q, in its lane (their right half), facing along it. */
  _stepTo(p, q, now, dt = 0, v = 0) {
    const side = this._right(p.walk, p.dir), off = side * p.lane * q.w * 0.8 + p.off;
    const x = q.x + q.nx * off, z = q.z + q.nz * off;
    // (from one lane line to another over a step or two, never sideways at once)
    if (now) { p.x = x; p.z = z; p.heading = headingOf(q.tx * p.dir, q.tz * p.dir); p.jumped = true; } else { const most = (v + 1.3) * dt, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > most ? most / d : 1; p.x += dx * k; p.z += dz * k; p.heading = turnTo(p.heading, v > 0.05 ? headingOf(q.tx * p.dir * 0.8 + dx * k / Math.max(dt, 1e-3) * 0.25, q.tz * p.dir * 0.8 + dz * k / Math.max(dt, 1e-3) * 0.25) : p.heading, 4 * dt); }
    this._settle(p, now ? 1 : dt);
  }

  _hold(p, x, z, dt) { const q = p.walk ? this._point(p.walk, p.s) : null, nx = q ? q.nx : -Math.sin(p.heading), nz = q ? q.nz : -Math.cos(p.heading); p.x = x + nx * p.off; p.z = z + nz * p.off; if (p.state === 'sit') p.y = p.fix.y; else this._settle(p, dt); }

  /** Feet on the ground: down a kerb over a step, never up onto a deck overhead. */
  _settle(p, dt) {
    const y = this.world.getGroundHeight(p.x, p.z, p.y + 0.6);
    p.y = dt >= 1 || Math.abs(y - p.y) > 1.5 ? y : p.y + Math.max(-1.6 * dt, Math.min(1.6 * dt, y - p.y));
  }

  /** Step out of the player's car's path: aside within the sidewalk, or out of the scene if it would still reach them. */
  _clear(p, car, dt) {
    const rx = p.x - car.x, rz = p.z - car.z, along = rx * car.fx + rz * car.fz, lat = rx * -car.fz + rz * car.fx;
    const ahead = car.hl + 1.5 + car.speed * 1.2;
    let goal = 0, nx, nz, lo, hi;
    if (p.link) { const l = p.link; nx = -(l.tz - l.z) / l.len; nz = (l.tx - l.x) / l.len; lo = -2.5; hi = 2.5; } else if (p.walk) { const q = this._point(p.walk, p.s), side = this._right(p.walk, p.dir) * p.lane * q.w * 0.8; nx = q.nx; nz = q.nz; const at = p.state === 'walk' ? side : q.w * 0.8; lo = -q.w - at; hi = q.w - at; } else { nx = -Math.sin(p.heading); nz = -Math.cos(p.heading); lo = p.state === 'sit' ? 0 : -0.8; hi = p.state === 'sit' ? 0 : 0.8; }
    if (car.speed > 0.5 && along > -car.hl - 1 && along < ahead && Math.abs(lat) < car.hw + 1.4) {
      const away = (lat >= 0 ? 1 : -1) * (nx * -car.fz + nz * car.fx); // away from the car's centre line: the way along n that grows |lat|
      goal = away >= 0 ? hi : lo;
      if (p.link && p.link.on && p.link.road) p.link.hold = Math.min(p.link.hold, 5);
    }
    const was = p.off;
    p.off += Math.max(-3.5 * dt, Math.min(3.5 * dt, goal - p.off)) * (goal ? 1 : 0.25); // quick aside, slowly back
    p.dodge = dt > 0 ? (p.off - was) / dt : 0; p.nx = nx; p.nz = nz;
    if (Math.abs(along) < car.hl + 0.5 && Math.abs(lat) < car.hw + 0.45) this._away(p, car.x, car.z); // it would reach them
  }

  /** Out of the scene at once, and walking somewhere else. */
  _away(p, x, z) {
    this.counts.cleared++;
    if (p.dog) { p.dog.fade = 0; }
    if (!this._place(p, x, z, 40, this.radius)) { p.show = false; }
    p.fade = 0; p.k = 0; if (p.push) this._pushes(p);
    if (p.dog) { p.dog.x = p.x; p.dog.z = p.z; p.dog.y = p.y; p.dog.jumped = true; p.dog.show = p.show; }
  }

  /** The clip that shows what p does, at the pace it does it. */
  _clip(p, now) {
    const C = this.kit.clips, L = p.look, b = now ? 0 : 0.3;
    if (Math.abs(p.dodge || 0) > 0.6 && p.state !== 'sit' && !(p.v > 0.3)) { // side steps, to whichever hand
      const left = (p.nx * -Math.cos(p.heading) + p.nz * Math.sin(p.heading)) * p.dodge, c = C.aside;
      this.crowd.play(p, 'aside', 0.12); p.rate = Math.min(3, Math.abs(p.dodge) / ((c && c.speed) || 0.5)) * (left > 0 ? 1 : -1); return;
    }
    if (p.state === 'walk' && p.v > 0.1) { const c = C[p.walkClip] || C.walk; this.crowd.play(p, p.walkClip, b); p.rate = p.v / (p.a.speed || c.speed || 1.3) / L.scale; return; }
    if (p.state === 'walk') { this.crowd.play(p, p.dog ? 'stand_lead' : L.stroller ? 'stand_push' : L.umbrella ? 'stand_umbrella' : p.i % 3 === 0 && !this.kit.lite ? 'phone' : p.i % 3 === 1 ? 'wait' : 'idle', b); p.rate = 1; } else { this.crowd.play(p, p.clip0 || 'idle', b); p.rate = 1; }
    const holds = /phone/.test(p.clip); if (holds !== !!L.held && this.kit.parts.has('phone')) { L.held = holds; L.parts = L.parts.filter((n) => n !== 'phone'); if (holds) L.parts.push('phone'); this.crowd.dress(p, L); }
  }

  /** A dog keeps to its walker's right, a little ahead. */
  _heel(d, dt) {
    const p = d.dogOf, h = p.heading, fx = -Math.sin(h), fz = -Math.cos(h), x = p.x + fx * 0.55 - fz * 0.62, z = p.z + fz * 0.55 + fx * 0.62;
    d.show = p.show;
    const dx = x - d.x, dz = z - d.z, g = Math.hypot(dx, dz);
    if (g > 6) { d.x = x; d.z = z; d.y = p.y; d.jumped = true; d.heading = h; return; }
    const v = g < 0.12 && !(p.v > 0.1) ? 0 : Math.min(3, p.v + (g - 0.05) * 2), m = Math.min(g, v * dt);
    if (g > 1e-4) { d.x += (dx / g) * m; d.z += (dz / g) * m; }
    d.heading = turnTo(d.heading, p.v > 0.1 && g > 0.3 ? headingOf(dx, dz) : h, 4 * dt);
    d.y += Math.max(-1.6 * dt, Math.min(1.6 * dt, this.world.getGroundHeight(d.x, d.z, d.y + 0.6) - d.y));
    const s = dt > 0 ? m / dt : 0;
    this.crowd.play(d, s > 0.15 ? 'dog_walk' : p.i % 2 ? 'dog_sit' : 'dog_stand', 0.25); d.rate = s > 0.15 ? s / 0.84 / d.look.scale : 1;
  }

  dispose() { this.crowd.dispose(); this.people.length = 0; }
}
