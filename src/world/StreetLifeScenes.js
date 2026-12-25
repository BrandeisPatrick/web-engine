// StreetLifeScenes: the scenes of a city's street life, one function a kind (SCENES), each laying out its pieces of the
// works kit in the site's own frame and moving what moves. StreetLife.js builds one when the camera comes near its site
// and takes it down behind it.
//
// The frame of a street site: the origin on the kerb line at its middle, +X to the kerb (the sidewalk is x > 0, the road
// x < 0), -Z the way the traffic beside it drives, so cars come from +Z. A plot or a plaza: the origin in its middle, -Z
// towards the street. A building's front: the origin on the wall, the street at x < 0.
//
// S, what a scene gets:
//   S.site, S.rnd() (seeded), S.city, S.phone
//   S.put(piece, x, z, { yaw, y, moving, color, scale: [x, y, z], free, level }) -> handle; y over the ground there. free: only
//        where nothing of the city stands; level: kept upright on a slope (else it follows the street's grade)
//   S.at(x, z, yaw, y) -> Matrix4 of a place;  S.set(handle, matrix)
//   S.box(x0, z0, x1, z1, h)     a collider
//   S.loose(type, x, z, yaw)     a thing the car knocks over (LOOSE)
//   S.person(kind, pose, x, z, yaw, y)   a place for somebody (StreetLife.people(); drawn by whoever draws people)
//   S.tick((dt, t) => ...)       per frame while the camera is within 170 m
//   S.puff(kind, x, y, z, vx, vy, vz)    a particle in the site's frame (StreetLife PUFFS)
//   S.sound(name, x, y, z, gain)         a loop there, heard near it
import * as THREE from 'three';

/** The things a car knocks over: LooseProps types, drawn with the kit's piece of that name. */
export const LOOSE = {
  lCone: { mass: 3.5, half: [0.17, 0.36, 0.17], e: 0.35 }, lDrum: { mass: 9, half: [0.29, 0.5, 0.29], e: 0.2 },
  lBarricade: { mass: 14, half: [0.62, 0.55, 0.28], e: 0.2 }, lCrowd: { mass: 18, half: [1.12, 0.55, 0.25], e: 0.2 },
  lCrate: { mass: 5, half: [0.3, 0.16, 0.22], e: 0.25 }, lBin: { mass: 7, half: [0.26, 0.45, 0.26], e: 0.2 },
};
const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const PAINTS = [0xf0eee8, 0xd9d4c8, 0x2f4a6a, 0x7a2a26, 0x35553f, 0xb88a2e, 0x3a3d42], CLOTHS = [0xb23a34, 0x2f6d9e, 0x3d8a5a, 0xd9a23a, 0x7a4b8f, 0xe8e4da, 0xd1693a];
const pick = (S, a) => a[Math.floor(S.rnd() * a.length)];
/** A value that goes from key to key ([seconds, ...values]) and round again. */
function track(keys) {
  const T = keys.reduce((a, k) => a + k[0], 0);
  return (t, out) => {
    t %= T;
    for (let i = 0; i < keys.length; i++) {
      if (t > keys[i][0]) { t -= keys[i][0]; continue; }
      const a = keys[(i + keys.length - 1) % keys.length], b = keys[i], u = ease(t / keys[i][0]);
      for (let k = 1; k < b.length; k++) out[k - 1] = lerp(a[k], b[k], u);
      return i;
    }
    return 0;
  };
}
const M = () => new THREE.Matrix4(), rotX = (a) => M().makeRotationX(a), _a = M(), _b = M();

// ------------------------------------------------------------------ machines
/** An excavator that digs before it and throws to its side: slew, boom, stick, bucket (rad). */
export function excavator(S, x, z, yaw, { side = 1, still = false } = {}) {
  const base = S.at(x, z, yaw), o = { moving: !still };
  S.put('excBase', x, z, { yaw });
  const h = ['excHouse', 'excBoom', 'excStick', 'excBucket'].map((n) => S.put(n, x, z, { yaw, ...o }));
  const f = [0, 0.05, 0.5, 0], play = track([[2.2, 0, 0.02, 0.95, 0.5], [1.6, 0, -0.10, 0.75, 0.2], [2.0, 0, -0.02, 0.05, -0.9], [1.6, 0, 0.32, 0.25, -1.0], [2.2, side * 1.35, 0.36, 0.55, -0.9], [1.2, side * 1.35, 0.36, 0.8, 0.6], [2.4, 0, 0.30, 0.8, 0.5]]);
  const pose = () => {
    const house = _a.copy(base).multiply(_b.makeRotationY(f[0]).setPosition(0, 1.02, 0)).clone();
    S.set(h[0], house);
    const boom = house.multiply(rotX(f[1]).setPosition(0.05, 0.62, -0.55)); S.set(h[1], boom);
    const stick = boom.multiply(rotX(f[2]).setPosition(0, 0.35, -5.6)); S.set(h[2], stick);
    S.set(h[3], stick.multiply(rotX(f[3]).setPosition(0, -2.7, 0)));
    return stick;
  };
  S.box(x - 1.5, z - 1.9, x + 1.5, z + 1.9, 3);
  let n = 0;
  if (still) { f[1] = -0.12; f[2] = 0.15; f[3] = -0.6; pose(); return; }
  const phase = S.rnd() * 9;
  S.tick((dt, t) => {
    const k = play(t + phase, f), e = pose().elements;
    if ((k === 1 || k === 2 || k === 5) && (n += dt) > 0.09) { n = 0; S.puffAt(k === 5 ? 'spill' : 'dust', e[12] + S.jit(0.4), e[13] - 0.9, e[14] + S.jit(0.4)); }
  });
  S.sound('life.diesel', x, 1.5, z, 0.5);
}

/** A wheel loader working back and forth over `run` metres, its arms up and down. */
function loader(S, x, z, yaw, run) {
  const h = S.put('loader', x, z, { yaw, moving: true }), a = S.put('loaderArm', x, z, { yaw, moving: true }), f = [0, 0];
  const play = track([[5, 0, 0.0], [2, 0, 0.55], [5, 1, 0.6], [2.5, 1, 0.75], [1.5, 1, 0.3], [1, 1, 0.05]]), phase = S.rnd() * 12;
  S.tick((dt, t) => { play(t + phase, f); const m = S.at(x + Math.sin(yaw) * run * f[0], z + Math.cos(yaw) * run * f[0], yaw); S.set(h, m); S.set(a, m.multiply(rotX(f[1]).setPosition(0, 1.75, -1.55))); });
}

/** A tower crane on its mast, `h` metres to the ring: it slews between two bearings, runs its trolley and hook. */
function towerCrane(S, x, z, h, bearings) {
  const n = Math.max(3, Math.round(h / 3)), top = 0.6 + n * 3;
  S.put('craneFoot', x, z, { level: true });
  for (let i = 0; i < n; i++) S.put('craneMast', x, z, { y: 0.6 + i * 3, level: true, far: 900 });
  const base = S.at(x, z, 0, top, true), hs = ['craneTop', 'craneTrolley', 'craneHook', 'loadBeams', 'rope'].map((p) => S.put(p, x, z, { y: top, moving: true, far: 900 }));
  const [a, b] = bearings, f = [0, 0, 0], low = -(top - 5), play = track([[14, a, 26, -6], [7, a, 26, low], [5, a, 26, low], [8, a, 24, -7], [16, b, 15, -7], [7, b, 15, low * 0.45], [6, b, 15, low * 0.45], [6, b, 18, -6]]), phase = S.rnd() * 60;
  let t0 = 0;
  const pose = (t) => {
    const k = play(t + phase, f), m = _a.copy(base).multiply(_b.makeRotationY(f[0])).clone();
    S.set(hs[0], m);
    const tr = m.multiply(_b.makeTranslation(0, 1.82, -f[1])).clone(); S.set(hs[1], tr);
    const hook = tr.clone().multiply(_b.makeTranslation(0, f[2], 0)); S.set(hs[2], hook);
    S.set(hs[4], tr.clone().multiply(_b.makeTranslation(0, f[2], 0)).multiply(_b.makeScale(1, -f[2] - 0.3, 1)));
    const up = k >= 2 && k <= 6; // the load hangs from the ground to the frame
    S.set(hs[3], up ? hook.multiply(_b.makeTranslation(0, -1.0, 0)).multiply(_b.makeRotationY(0.5)) : _b.makeScale(0, 0, 0).setPosition(tr.elements[12], tr.elements[13], tr.elements[14]).clone());
  };
  pose(0);
  S.tick((dt, t) => { if (t - t0 > 0.03 || t < t0) { t0 = t; pose(t); } }, 420);
  S.box(x - 2.2, z - 2.2, x + 2.2, z + 2.2, 8);
}

/** A mobile crane, its boom up over `yaw`, a hook that goes up and down. */
function mobileCrane(S, x, z, yaw, slew) {
  S.put('mobileCrane', x, z, { yaw });
  const base = S.at(x, z, yaw), hs = ['mobHouse', 'mobBoom', 'craneHook', 'rope'].map((p) => S.put(p, x, z, { yaw, moving: true, far: 500 }));
  const f = [0, 0, 0], play = track([[9, slew - 0.35, 1.02, -14], [5, slew - 0.35, 1.02, -5], [10, slew + 0.4, 0.92, -5], [6, slew + 0.4, 0.92, -13], [4, slew + 0.4, 0.92, -13], [6, slew + 0.4, 1.0, -4]]), phase = S.rnd() * 30;
  S.tick((dt, t) => {
    play(t + phase, f);
    const m = _a.copy(base).multiply(_b.makeRotationY(f[0]).setPosition(0, 1.5, 1.3)).clone(); S.set(hs[0], m);
    const boom = m.multiply(rotX(f[1]).setPosition(0, 0.95, 1.4)); S.set(hs[1], boom);
    const tip = new THREE.Vector3(0, 0.1, -24.2).applyMatrix4(boom);
    S.set(hs[2], M().makeTranslation(tip.x, tip.y + f[2], tip.z)); S.set(hs[3], M().makeTranslation(tip.x, tip.y + f[2], tip.z).multiply(_b.makeScale(1, -f[2], 1)));
  }, 260);
  S.box(x - 1.5, z - 6, x + 1.5, z + 4.8, 3); S.box(x - 3.2, z - 1.4, x + 3.2, z - 0.6, 1); S.box(x - 3.2, z + 4, x + 3.2, z + 4.7, 1);
}

const vehicleBox = (S, x, z, w, l, h) => S.box(x - w / 2, z - l / 2, x + w / 2, z + l / 2, h);

// ------------------------------------------------------------------ road works
/** The closed lane's edge: signs before it, a taper of cones, drums along the traffic side, barricades across the end. */
function closure(S, { sign = 'signLane', board = true } = {}) {
  const { L, W } = S.site, z0 = L / 2, taper = Math.min(13, L * 0.36), e = -W + 0.42;
  S.put('signWork', 0.75, z0 + 34, { free: true }); S.put(sign, 0.75, z0 + 15, { free: true });
  const n = Math.max(4, Math.round(taper / 2.4));
  for (let i = 0; i <= n; i++) S.loose('lCone', lerp(-0.45, e, i / n), z0 - (taper * i) / n);
  for (let z = z0 - taper - 3; z > -z0 + 1.5; z -= 3.2) S.loose('lDrum', e, z);
  for (const x of [e + 0.75, e + 2.2, ...(W > 4.4 ? [e + 3.65] : [])]) if (x < -0.4) S.loose('lBarricade', x, -z0 + 0.4, 0);
  if (board && L > 24) { S.put('arrowBoard', -W / 2, z0 - taper - 1.2); S.box(-W / 2 - 1, z0 - taper - 2.4, -W / 2 + 1, z0 - taper - 0.6, 2.8); }
  return { z0: z0 - taper, e };
}

export const SCENES = {
  works(S) {
    const { L, W } = S.site, { z0 } = closure(S), big = L > 40, x = -W / 2;
    const end = -L / 2 + 2;
    if (L > 30) {
      const ez = big ? -7.5 : end + 3.2; // the machine downstream of its trench, digging towards the traffic's origin
      S.put('trench', x, ez + 8.6); if (big) S.put('trench', x, ez + 14.4);
      S.put('spoil', x + 1.35, ez + 9.5, { yaw: 0.1 });
      excavator(S, x, ez, PI, { side: 1 });
      if (big) { S.put('tipper', x, end + 5.2, { yaw: 0, color: pick(S, PAINTS) }); S.put('tipperBed', x, end + 5.2 + 3.35, { y: 1.2 }); vehicleBox(S, x, end + 5, 2.5, 8, 3); }
      S.person('worker', 'digging', x - 1.25, ez + 11, PI / 2); S.person('worker', 'standing', x + 1.5, ez + 13, -PI / 2); S.person('worker', 'pointing', x + 1.4, ez + 3.5, PI);
    } else {
      S.put('roadPlate', x, 1); S.put('spoil', x + 1, -4); S.put('generator', x, end + 3); vehicleBox(S, x, end + 3, 1.5, 2.6, 1.5);
      S.person('worker', 'jackhammer', x, 3.6, 0); S.person('worker', 'standing', x + 1.4, 2, -PI / 2);
      let n = 0; S.tick((dt) => { if ((n += dt) > 0.13) { n = 0; S.puff('dust', x, 0.15, 2.9, S.jit(0.5), 0.5, S.jit(0.5)); } });
      S.sound('life.hammer', x, 0.6, 3, 0.4);
    }
    S.person('worker', 'flagging', -W + 1.1, z0 + 2.2, 0);
    S.put('lightTower', 0.9, z0 - 3, { yaw: PI / 2, free: true });
    if (big) { S.put('stackPipes', x + 0.8, z0 - 5.6, { scale: [0.62, 0.62, 0.8] }); }
  },
  delivery(S) { // double parked: the van in the kerb lane, its flashers on, the driver with a sack truck
    const { L, W, lane } = S.site, x = -W + lane / 2;
    S.put('boxVan', x, -1.2, { color: pick(S, PAINTS) }); vehicleBox(S, x, -1.2, 2.1, 6.4, 2.7);
    for (let i = 0; i < 4; i++) S.loose('lCone', x + 0.9 - i * 0.65, L / 2 - 1 - i * 0.9);
    S.put('handTruck', x + 1.9, 2.4, { yaw: -0.6 }); S.person('driver', 'unloading', x + 0.3, 2.9, 0);
  },
  van(S) {
    S.put('boxVan', -S.site.W / 2 - 0.05, -1, { color: pick(S, PAINTS) }); vehicleBox(S, -S.site.W / 2, -1, 2.1, 6.4, 2.7);
    S.loose('lCone', -S.site.W / 2 - 0.5, 3.4); S.loose('lCone', -S.site.W / 2 + 0.5, 3.4);
    for (let i = 0; i < 3; i++) S.loose('lCrate', 0.7 + 0.1 * i, 1.2 + i * 0.6, 0.3 * i);
    S.put('handTruck', 1.4, 2.8, { yaw: 1.2, free: true }); S.person('driver', 'walking', 2.2, 2.2, -PI / 2);
  },
  patch(S) { // works in the parking lane
    const { L, W } = S.site, z0 = L / 2, e = -W + 0.3;
    S.put('signWork', 0.75, z0 + 16, { free: true });
    for (let i = 0; i < 4; i++) S.loose('lCone', lerp(-0.4, e, i / 3), z0 - i * 1.1);
    for (let z = z0 - 5.4; z > -z0 + 1; z -= 2.9) S.loose(z % 2 > 1 ? 'lDrum' : 'lCone', e, z);
    S.loose('lBarricade', -W / 2, -z0 + 0.3, 0);
    if (S.rnd() < 0.5 && L > 20) {
      excavator(S, -W / 2, -z0 + 4.5, PI, { still: true });
      S.put('spoil', -W / 2 + 0.4, 5.2); S.put('roadPlate', -W / 2, 1.8, { yaw: PI / 2, scale: [0.7, 1, 0.8] });
    } else {
      S.put('skip', -W / 2, -z0 + 5, { yaw: PI / 2, color: pick(S, [0xb88a2e, 0x35553f, 0x2f4a6a, 0x9c3a22]) }); vehicleBox(S, -W / 2, -z0 + 5, 2.4, 5.4, 1.6);
      S.put('generator', -W / 2, 3.2); vehicleBox(S, -W / 2, 3.2, 1.5, 2.6, 1.6);
    }
    S.person('worker', 'standing', 0.8, 1, -PI / 2); S.person('worker', 'kneeling', -W / 2, 5.6, 0);
  },
  breakdown(S) {
    const x = -S.site.W / 2 - 0.05;
    S.put('car', x, -1); vehicleBox(S, x, -1, 1.9, 4.6, 1.5);
    S.put('triangle', x, 6.1, { free: true });
    S.person('adult', 'phoning', 0.9, -0.5, -PI / 2);
    let n = 0; S.tick((dt) => { if ((n += dt) > 0.16) { n = 0; S.puff('steam', x + S.jit(0.4), 0.95, -2.9, S.jit(0.2), 0.8, -0.1); } });
  },
  steam(S) { // the striped stack over a manhole
    const x = -S.site.W / 2;
    S.put('steamStack', x, 0); S.box(x - 0.3, -0.3, x + 0.3, 0.3, 3);
    for (const [a, b] of [[-0.7, 1.2], [0.6, 1.3], [-0.7, -1.2], [0.6, -1.2]]) S.loose('lCone', x + a, b);
    let n = 0; S.tick((dt) => { if ((n += dt) > 0.07) { n = 0; S.puff('steam', x + S.jit(0.15), 3.0, S.jit(0.15), S.jit(0.25), 1.7, S.jit(0.25)); } });
  },
  hydrant(S) { // opened: a jet over the parking lane, a wet street
    S.put('openHydrant', 0.55, 0, { yaw: PI });
    S.box(0.4, -0.15, 0.7, 0.15, 0.8);
    let n = 0; S.tick((dt) => { for (n = Math.min(0.1, n + dt); n > 0.005; n -= 0.005) S.puff('water', 0.3, 0.45, S.jit(0.05), -4.9 + S.jit(0.8), 2.3 + S.jit(0.5), S.jit(0.45)); });
    S.person('child', 'playing', -1.2, 1.7, 0.6); S.person('child', 'running', -1.6, -1.6, 2.2); S.person('adult', 'standing', 2.0, 1.4, -PI / 2);
    S.sound('life.water', 0.3, 0.5, 0, 0.5);
  },
  scaffold(S) { // the origin on the wall
    const { L, h } = S.site, n = Math.round(L / 2.5), up = Math.min(10, Math.max(3, Math.floor(h / 2)));
    const y = PI / 2; // along +X of the piece runs -Z here, its street face to -X
    for (let i = 0; i < n; i++) {
      const z = L / 2 - i * 2.5;
      S.put('scaffoldBase', -0.12, z, { yaw: y });
      for (let k = 0; k < up; k++) { S.put('scaffold', -0.12, z, { yaw: y, y: 0.05 + k * 2 }); if (k > 1 && k < up - 1) S.put('scaffoldNet', -0.14, z, { yaw: y, y: 0.05 + k * 2 }); }
      S.put('scaffoldFan', -0.12, z, { yaw: y, y: 2.5 });
    }
    S.put('scaffoldBase', -0.12, -L / 2, { yaw: y });
    for (const z of [L / 2, -L / 2]) S.box(-1.4, z - 0.12, -0.05, z + 0.12, 2.6);
    for (let i = 1; i < n; i++) S.box(-1.42, L / 2 - i * 2.5 - 0.1, -1.22, L / 2 - i * 2.5 + 0.1, 2.6);
    S.loose('lCone', -1.8, L / 2 + 0.4); S.loose('lCone', -1.8, -L / 2 - 0.4);
    S.person('worker', 'standing', -0.7, 1.2, -PI / 2, 0.05 + 2 * Math.min(up - 1, 3)); S.person('worker', 'kneeling', -0.7, -3.4, PI / 2, 0.05 + 2 * Math.min(up - 1, 4));
  },
  foodtrucks(S) {
    const { L, W } = S.site, n = L > 20 ? 3 : 2, x = -W / 2 - 0.1;
    for (let i = 0; i < n; i++) {
      const z = L / 2 - 3.8 - i * 7.6, c = pick(S, [0xe8c14a, 0x5aa6a0, 0xd96a4a, 0xf0eee8, 0x7fb069, 0xc75b7a]);
      S.put('foodTruck', x, z, { color: c }); vehicleBox(S, x, z, 2.2, 6.6, 2.8);
      S.put('table', 3.2, z - 1.6, { yaw: PI / 2, free: true, color: pick(S, CLOTHS) });
      S.person('server', 'leaning', x + 0.5, z + 0.3, -PI / 2, 0.55);
      for (let k = 0; k < 3; k++) S.person('adult', 'queueing', 1.6 + k * 0.05, z + 0.4 + k * 0.85, k ? 0 : PI / 2);
    }
    S.loose('lBin', 1.0, -L / 2 + 0.6);
    S.sound('life.crowd', 1.5, 1.6, 0, 0.35);
  },
  film(S) { // vans along the kerb, a camera on its track, lamps and a silk round a mark on the sidewalk
    const { L, W } = S.site, x = -W / 2;
    for (const z of [L / 2 - 4, L / 2 - 11.5]) { S.put('boxVan', x, z, { color: 0xf0eee8 }); vehicleBox(S, x, z, 2.1, 6.4, 2.7); }
    S.put('generator', x, L / 2 - 17); vehicleBox(S, x, L / 2 - 17, 1.5, 2.6, 1.6);
    S.put('filmCamera', x, -3.4, { yaw: -PI / 2 - 0.0 }); S.box(x - 0.6, -5, x + 0.6, -1.8, 1.7);
    S.put('filmLight', x - 0.1, -7.6, { yaw: -PI * 0.7 }); S.put('filmLight', x + 0.1, 1.2, { yaw: -PI * 0.32 }); S.put('filmFlag', x + 0.2, -10.4, { yaw: -PI * 0.75 });
    S.put('directorSet', x + 0.1, 3.8, { yaw: -PI / 2 }); S.put('signEvent', 0.75, L / 2 + 12, { free: true });
    for (let i = 0; i < 9; i++) S.loose(i % 4 ? 'lCone' : 'lBarricade', -W + 0.25, L / 2 - 0.5 - i * (L - 1) / 8, PI / 2);
    S.person('adult', 'filming', x + 0.7, -3.4, PI / 2); S.person('adult', 'sitting', x + 0.1, 4.3, -PI / 2, 0.17); S.person('adult', 'acting', 1.7, -3.2, PI); S.person('adult', 'acting', 1.7, -4.6, 0);
  },

  // ---------------------------------------------------------------- the plot of a building going up
  building(S) {
    const { W, L } = S.site, hw = W / 2, hl = L / 2; // hl: the street side at z = -hl
    S.put('pad', -hw, -hl, { scale: [W, 1, L], y: 0.02, level: true });
    // hoarding round it, a gate in the street side
    const gate = 4.8, gx = hw > 13 ? -hw * 0.45 : -gate / 2, tone = pick(S, [0x2f5a86, 0x3d7a5a, 0xe8e4da, 0x8a3a2e, 0xc98a2a]);
    const run = (x0, z0, yaw, len) => { const n = Math.floor(len / 2.4), s = len / (n * 2.4), dx = Math.cos(yaw), dz = -Math.sin(yaw); for (let i = 0; i < n; i++) S.put('hoarding', x0 + dx * i * 2.4 * s, z0 + dz * i * 2.4 * s, { yaw, scale: [s, 1, 1], color: tone }); };
    run(-hw, -hl, 0, gx + hw); run(gx + gate, -hl, 0, hw - gx - gate); run(hw, -hl, -PI / 2, L); run(hw, hl, PI, W); run(-hw, hl, PI / 2, L);
    S.put('siteGate', gx, -hl); S.put('hoardingSign', gx + gate + 1.6, -hl - 0.01, { y: 1.2 }); S.put('hoardingSign', gx - 1.6, -hl - 0.01, { y: 1.2 });
    S.box(-hw, -hl - 0.05, gx, -hl + 0.15, 2.4); S.box(gx, -hl - 0.05, gx + gate, -hl + 0.15, 2.4); S.box(gx + gate, -hl - 0.05, hw, -hl + 0.15, 2.4);
    S.box(-hw - 0.05, -hl, -hw + 0.15, hl, 2.4); S.box(hw - 0.15, -hl, hw + 0.05, hl, 2.4); S.box(-hw, hl - 0.15, hw, hl + 0.05, 2.4);
    // the frame at the back, a yard behind the gate
    const yard = Math.min(11, Math.max(8, L * 0.36)), nx = Math.max(2, Math.floor((W - 2) / 6) - (W > 34 ? 1 : 0)), nz = Math.max(1, Math.floor((L - yard - 1) / 6));
    const F = 3 + Math.floor(S.rnd() * 5) + (S.site.h > 20 ? 2 : 0), x0 = -nx * 3 + (W > 34 ? 2 : 0), z0 = hl - 0.8 - nz * 6, core = nx > 2 ? 1 : 0;
    for (let f = 0; f < F; f++) {
      const last = f === F - 1, cut = last ? Math.max(1, nx - 1 - Math.floor(S.rnd() * 2)) : nx;
      for (let i = 0; i <= cut; i++) for (let k = 0; k <= nz; k++) {
        const e = i === cut || k === nz;
        if (!e) S.put('frame', x0 + i * 6, z0 + k * 6, { y: f * 3.8, level: true });
        else { if (k < nz) S.put('frame', x0 + i * 6, z0 + k * 6, { y: f * 3.8, scale: [0.02, 1, 1], level: true }); if (i < cut) S.put('frame', x0 + i * 6, z0 + k * 6, { y: f * 3.8, scale: [1, 1, 0.02], level: true }); }
        if (!e && f < F - 1) S.put('frameDeck', x0 + i * 6, z0 + k * 6, { y: (f + 1) * 3.8 + 0.13, level: true });
      }
      if (f && f < F) for (let i = 0; i < nx; i++) S.put('frameRail', x0 + i * 6, z0 + 0.05, { y: f * 3.8 + 0.13, level: true });
    }
    for (let f = 0; f <= F; f++) S.put('frameCore', x0 + core * 6 + 0.02, z0 + (nz - 1) * 6 - 0.02, { y: f * 3.8, scale: [0.99, 1, 0.99], level: true });
    S.put('rebar', x0 + core * 6, z0 + (nz - 1) * 6, { y: (F + 1) * 3.8, level: true });
    S.box(x0 - 0.2, z0 - 0.2, x0 + nx * 6 + 0.2, z0 + nz * 6, F * 3.8);
    // the crane beside the frame, reaching over the street and the frame; the yard
    const top = (F + 1) * 3.8 + 11;
    towerCrane(S, x0 + nx * 6 + 2.6 < hw - 1.2 ? x0 + nx * 6 + 2.6 : hw - 2.6, z0 - 2.8, top, [0.5 + S.rnd() * 0.9, PI * (0.75 + 0.3 * S.rnd())]);
    const yz = -hl + yard / 2;
    if (S.rnd() < 0.6 && W > 24) { S.put('siteOffice', -hw + 3.4, z0 - 1.9, { yaw: PI, color: 0xe8e6e0 }); S.box(-hw + 0.3, z0 - 3.2, -hw + 6.5, z0 - 0.6, 5.3); }
    else S.put('dirtPile', -hw + 3, z0 - 2.8);
    const mob = W > 30 && S.rnd() < 0.35; // a mobile crane takes the whole yard
    if (!mob && (yard > 8.5 || W > 26)) { const v = pick(S, ['mixer', 'tipper', 'flatbed']); S.put(v, gx + gate / 2, yz - 0.2, { yaw: PI, color: pick(S, PAINTS) });
      if (v === 'mixer') { const d = S.put('mixerDrum', gx + gate / 2, yz - 0.2, { moving: true, yaw: PI }), m0 = S.at(gx + gate / 2, yz - 0.2, PI).multiply(rotX(-0.14).setPosition(0, 2.05, -1.15)); S.tick((dt, t) => S.set(d, _a.copy(m0).multiply(_b.makeRotationZ(t * 0.9)).clone())); }
      if (v === 'tipper') S.put('tipperBed', gx + gate / 2, yz - 0.2 - 3.35, { yaw: PI, y: 1.2 }); }
    if (!mob && hw > 12) { excavator(S, hw - 6.5, yz + 0.5, PI / 2, { side: -1 }); S.put('dirtPile', hw - 13.2, yz + 0.3); }
    S.put('stackBlocks', -hw + 2, -hl + 2.2); S.put('stackTimber', -hw + 4.4, -hl + 3); S.put('stackRebar', hw - 2, z0 + 2 > hl - 3 ? yz : z0 + 1); S.put('toilet', hw - 1.3, -hl + 1.2, { color: pick(S, [0x2f6d9e, 0x3d8a5a]) });
    S.put('lightTower', -hw + 1.6, -hl + 5.6, { yaw: -2.4 });
    // welding high on the frame, workers
    const wy = (F - 1) * 3.8 + 0.3, wx = x0 + 6, wz = z0;
    let n = 0, on = 0; S.tick((dt, t) => { on = Math.sin(t * 0.9) > 0.1 && Math.sin(t * 2.3) > -0.6; if (on && (n += dt) > 0.012) { n = 0; for (let i = 0; i < 2; i++) S.puff('spark', wx, wy + 3.4, wz, S.jit(2.2), 0.6 + S.jit(1), -0.8 + S.jit(1.8)); } }, 260);
    S.person('worker', 'welding', wx - 0.3, wz + 0.5, 0, wy + 3.8 - 3.6); S.person('worker', 'pointing', gx + gate + 2.5, -hl + 2.6, 0); S.person('worker', 'standing', gx + gate + 3.6, -hl + 3.2, PI / 2); S.person('worker', 'walking', 0, yz + 2, PI / 2); S.person('worker', 'standing', x0 + 3, z0 + 1, PI, 2 * 3.8 + 0.13);
    S.sound('life.diesel', 0, 1.5, yz, 0.45);
    if (mob) mobileCrane(S, 1.5, yz + 0.6, PI / 2, 0.5);
  },

  // ---------------------------------------------------------------- plazas
  market(S) {
    const { W } = S.site, n = Math.floor(W / 3.6);
    for (const [z, yaw] of [[-2.6, PI], [2.6, 0]]) for (let i = 0; i < n; i++) {
      const x = -((n - 1) * 3.6) / 2 + i * 3.6;
      if (!S.put('stall', x, z, { yaw, color: pick(S, CLOTHS), free: true })) continue;
      S.box(x - 1.45, z - 1, x + 1.45, z + 1, 2.1); // the counters
      S.person('server', 'standing', x + S.jit(0.6), z + (yaw ? -0.16 : 0.16), yaw); // (between the table and the cartons behind it)
      if (S.rnd() < 0.8) S.person('adult', 'browsing', x + S.jit(0.9), z - (yaw ? -1.8 : 1.8), yaw + PI);
      if (S.rnd() < 0.5) S.loose('lCrate', x + 1.5, z + (yaw ? 1.6 : -1.6), S.rnd());
    }
    for (const x of [-5, 5]) S.put('bunting', x - 5, 0, { y: 3.5 });
    S.person('adult', 'walking', -3, 0, PI / 2); S.person('adult', 'walking', 4, 0.4, -PI / 2);
    S.sound('life.crowd', 0, 1.6, 0, 0.4);
  },
  stage(S) {
    S.put('stage', 0, 3.4); S.box(-3, 1.4, 3, 5.4, 1); S.box(-4.1, 1.2, -3.3, 1.9, 2); S.box(3.3, 1.2, 4.1, 1.9, 2);
    for (let i = 0; i < 4; i++) S.loose('lCrowd', -3.6 + i * 2.4, 0.4);
    S.put('featherFlag', -5.6, 1, { color: 0xb23a34, free: true }); S.put('featherFlag', 5.4, 1, { color: 0xd9a23a, free: true });
    for (const [x, p] of [[-1.3, 'guitar'], [0, 'singing'], [1.4, 'guitar']]) S.person('musician', p, x, 2.9, 0, 0.72);
    S.person('musician', 'drumming', 0, 4.8, 0, 0.72);
    for (let i = 0; i < 12; i++) S.person('adult', i % 3 ? 'watching' : 'dancing', -4 + (i % 6) * 1.6 + S.jit(0.4), -1.4 - Math.floor(i / 6) * 1.5 + S.jit(0.4), PI);
    S.sound('life.band', 0, 2, 2, 0.6);
  },
  flags(S) {
    const c = CLOTHS.slice(); for (const x of [-4.5, 0, 4.5]) { S.put('flagPole', x, 0, { yaw: S.site.windYaw ?? 0.4, color: c.splice(Math.floor(S.rnd() * c.length), 1)[0], free: true }); S.box(x - 0.1, -0.1, x + 0.1, 0.1, 8); }
  },
  pigeons(S) { // they peck about, and fly up when the car comes
    const n = S.phone ? 6 : 16, birds = [];
    for (let i = 0; i < n; i++) {
      const b = { x: S.jit(3.6), z: S.jit(3.6), yaw: S.rnd() * 6.28, s: S.rnd() * 9, up: -1, dx: S.jit(1), dz: S.jit(1), v: 3 + S.rnd() * 3 };
      b.h = ['pigeon', 'pigeonWing', 'pigeonWing'].map((p, k) => S.put(p, b.x, b.z, { moving: true, level: true, far: k ? 90 : 130 }));
      if (b.h[0]) birds.push(b);
    }
    let gone = 0;
    S.tick((dt, t) => {
      const c = S.near(); // the player in the site's frame: [x, z, speed]
      const scare = c && Math.hypot(c[0], c[1]) < 7 + c[2] * 0.7;
      if (scare && !gone) { gone = 1; S.shot('life.flap', 0, 1, 0, 0.6); }
      let left = 0;
      for (const b of birds) {
        if (gone && !b.go) { b.up = -0.001 - 0.25 * ((b.s * 7) % 1); b.go = true; }
        let y = 0, flap = 0, fold = 1, pitch = 0;
        if (b.go) {
          b.up += dt;
          if (b.up > 0) {
            const u = b.up; b.yaw = Math.atan2(-b.dx, -b.dz); b.x += b.dx * b.v * dt * Math.min(2, u * 2); b.z += b.dz * b.v * dt * Math.min(2, u * 2);
            y = 1.6 * u + 0.5 * u * u; flap = Math.sin(u * 42) * 0.9; fold = 0; pitch = 0.5;
            if (u > 7) { y = 60; b.done = true; } else left++;
          }
        } else { pitch = Math.sin(t * 2.2 + b.s) > 0.55 ? -0.75 : 0; if (Math.sin(t * 0.7 + b.s * 3) > 0.6) { b.x -= Math.sin(b.yaw) * 0.25 * dt; b.z -= Math.cos(b.yaw) * 0.25 * dt; b.yaw += Math.sin(b.s) * dt; } left++; }
        const m = S.at(b.x, b.z, b.yaw, y, true).multiply(rotX(pitch));
        if (b.done) m.scale(new THREE.Vector3(0, 0, 0));
        S.set(b.h[0], m);
        S.set(b.h[1], m.clone().multiply(_a.makeRotationZ(fold ? -1.25 : flap).setPosition(0.045, 0.17, 0)).multiply(_b.makeRotationY(fold ? -1.2 : 0)));
        S.set(b.h[2], m.clone().multiply(_a.makeScale(-1, 1, 1).setPosition(-0.045, 0.17, 0)).multiply(_b.makeRotationZ(fold ? -1.25 : flap)).multiply(M().makeRotationY(fold ? -1.2 : 0)));
      }
      if (gone && !left && (gone += dt) > 25 && !(c && Math.hypot(c[0], c[1]) < 30)) { gone = 0; for (const b of birds) { b.go = b.done = false; b.up = -1; b.x = S.jit(3.6); b.z = S.jit(3.6); } }
    });
    S.person('adult', 'watching', 3.9, 4.0, 0.7);
  },

  // ---------------------------------------------------------------- a street shut to traffic (the origin on its right kerb)
  race(S) {
    const { L, hw } = S.site, c = -hw, z1 = -L / 2 + 6;
    ends(S);
    S.put('raceArch', c, z1 + 8, { scale: [Math.min(1.25, Math.max(0.72, (hw * 2 - 0.6) / 9.6)), 1, 1], level: true }); for (const s of [-1, 1]) S.box(c + s * (hw - 0.2) - 0.6, z1 + 7.4, c + s * (hw - 0.2) + 0.6, z1 + 8.6, 5);
    for (let z = L / 2 - 7; z > z1; z -= 2.4) for (const x of [-0.55, -2 * hw + 0.55]) S.loose('lCrowd', x, z, PI / 2);
    for (let i = 0; i < 4; i++) S.put('table', -1.5, L / 2 - 16 - i * 2.1, { yaw: PI / 2, y: 0 }); S.box(-1.9, L / 2 - 23.4, -1.1, L / 2 - 15, 0.8);
    for (let z = L / 2 - 12, i = 0; z > z1 + 12; z -= 14, i++) for (const x of [0.5, -2 * hw - 0.5]) S.put('featherFlag', x, z, { yaw: PI / 2, color: CLOTHS[(i + (x > 0 ? 2 : 0)) % CLOTHS.length], free: true });
    S.put('tent', -2 * hw + 2.3, z1 + 1.4, { color: 0xe8e4da }); S.box(-2 * hw + 0.9, z1, -2 * hw + 3.7, z1 + 2.8, 2);
    const run = Math.min(26, Math.floor(L / 4));
    for (let i = 0; i < run; i++) S.person('runner', 'running', c + S.jit(hw - 2.6), L / 2 - 8 - ((L - 18) * i) / run, 0, 0, { path: [[c, L / 2 - 6], [c, z1]], speed: 3 + S.rnd() * 1.6 });
    for (let i = 0; i < 30; i++) S.person('adult', i % 4 ? 'cheering' : 'watching', i % 2 ? 0.9 : -2 * hw - 0.9, L / 2 - 8 - ((L - 16) * i) / 30, i % 2 ? PI / 2 : -PI / 2);
    S.sound('life.crowd', c, 1.6, z1 + 14, 0.7);
  },
  parade(S) {
    const { L, hw } = S.site, c = -hw, run = L - 26;
    ends(S);
    for (let z = L / 2 - 7; z > -L / 2 + 6; z -= 2.4) for (const x of [-0.5, -2 * hw + 0.5]) S.loose('lCrowd', x, z, PI / 2);
    // the floats crawl down the street and turn up again at its start
    const floats = [['floatStar', 0], ['floatWhale', 0.36], ['floatStar', 0.7]].slice(0, L > 100 ? 3 : 2).map(([p, k]) => ({ h: S.put(p, c, 0, { moving: true }), k }));
    const spot = floats.map(() => [0, 0]);
    S.dyn((k) => floats[k] && [c + (0), spot[k][0], 2.7, 7.3, 2.2], floats.length);
    S.tick((dt, t) => floats.forEach((f, i) => { const u = ((t * 0.9) / run + f.k) % 1, z = L / 2 - 13 - u * run; spot[i][0] = z; S.set(f.h, S.at(c + Math.sin(t * 0.3 + i) * 0.15, z, 0)); if (i === 1 && S.rnd() < 0.25) S.puff('confetti', c + S.jit(1.2), 3.6, z + S.jit(3), S.jit(1.6), 2 + S.jit(1), S.jit(1.6)); }), 230);
    for (let x = c - hw, i = 0; i < 1; i++) for (let z = L / 2 - 20; z > -L / 2 + 12; z -= 24) S.put('bunting', x, z, { y: 6.2, scale: [(2 * hw) / 10, 1, 1] });
    for (let i = 0; i < 40; i++) S.person('adult', i % 3 ? 'cheering' : 'watching', i % 2 ? 0.9 : -2 * hw - 0.9, L / 2 - 8 - ((L - 16) * i) / 40, i % 2 ? PI / 2 : -PI / 2);
    for (let i = 0; i < 10; i++) S.person('marcher', 'marching', c - 1.8 + (i % 3) * 1.8, L / 2 - 30 - Math.floor(i / 3) * 1.8, 0, 0, { path: [[c, L / 2 - 12], [c, -L / 2 + 12]], speed: 0.9 });
    S.sound('life.band', c, 2, 0, 0.7); S.sound('life.crowd', c, 1.6, 20, 0.5);
  },
};

/** Barricades across both ends of a shut street, a sign before each. */
function ends(S) {
  const { L, hw } = S.site;
  for (const s of [1, -1]) {
    const n = Math.floor((2 * hw - 0.6) / 1.5), x0 = -hw - ((n - 1) * 1.5) / 2;
    for (let i = 0; i < n; i++) S.loose('lBarricade', x0 + i * 1.5, s * (L / 2 - 1.5), 0);
    S.put('signEvent', s > 0 ? 0.8 : -2 * hw - 0.8, s * (L / 2 + 2), { yaw: s > 0 ? 0 : PI, free: true });
  }
}
