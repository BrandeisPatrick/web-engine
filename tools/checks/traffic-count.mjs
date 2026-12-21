// How many cars the driver sees, in Node (no browser), by source: the simulated fleet (TrafficSim), the far cars past
// it (FarTraffic) and the parked cars (Props). The city's world as its game builds it (lib.mjs cityWorld), its traffic
// on a tier (samples/shared/fleet.js CITY_TRAFFIC), the player's car and the chase camera behind it (ChaseRig's
// distance, height and field of view by speed) at two places: standing at the start (the map's first named start, else
// its spawn) and driving a route of tools/checks/data/<city>-routes.json at 27 m/s. Counted every second (the start,
// after the first 30 s) or half second (the drive): the cars in the view's frustum and those with no building between
// the camera and them (2D, at car height, against the footprints): `seen`, by distance band; and round the car, the
// moving cars per lane-km of freeway and of street within 200 m and the share of them standing (a queue shows there).
//   node --import ./test/helpers/dom-shim.mjs tools/checks/traffic-count.mjs <city> [--tier=desktop|mobile]
//        [--secs=150] [--aspect=1.778] [--route=a,b] [--out=f.json] [--src=dir --count=n --far=spacing,max]
// --route: the routes driven one after the other (default: Atlanta's northbound Connector, connector-nb-1,2; the
// other cities' first route). The before of a change: another commit's engine (`git archive <ref> src | tar -x -C
// <dir>`, --src=<dir>/src) with the fleet it had (--count: a fixed fleet, as the cities had; --far: its far cars).
import fs from 'node:fs';
import * as THREE from 'three';
import { cityWorld, repoRoot } from './lib.mjs';

const a = Object.fromEntries(process.argv.slice(3).map((s) => { const [k, v] = s.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const city = process.argv[2], tier = a.tier || 'desktop', aspect = +(a.aspect || 16 / 9), SECS = +(a.secs || 150);
const log = console.log; for (const k of ['info', 'log', 'warn']) console[k] = () => {};
const { world, engine, traffic } = await cityWorld(city, a.src);
const T = (traffic || {})[tier] || {};
const area = { recycleRadius: 700, spawnRadius: 620, ...T.area };
const far = a.far ? { spacing: +a.far.split(',')[0], max: +a.far.split(',')[1] } : T.far;
const fleet = a.count ? { count: +a.count } : { density: T.density };
const routes = JSON.parse(fs.readFileSync(`${repoRoot}tools/checks/data/${city}-routes.json`, 'utf8'));
const names = a.route ? a.route.split(',') : city === 'atlanta' ? ['connector-nb-1', 'connector-nb-2'] : [Object.keys(routes)[0]];
const o = world.offset, W = ([x, z]) => [x - o.x, z - o.z];

// building footprints (world frame) for a 2D line-of-sight test at car height
const CELL = 32, walls = new Map();
for (const b of world.data.buildings || []) {
  if (!b.p || b.p.length < 3 || (b.mh || 0) > 2.2 || !((b.h || 0) >= 3)) continue;
  for (let i = 0; i < b.p.length; i++) {
    const p = b.p[i], q = b.p[(i + 1) % b.p.length];
    for (let ci = Math.floor(Math.min(p[0], q[0]) / CELL); ci <= Math.floor(Math.max(p[0], q[0]) / CELL); ci++) for (let ck = Math.floor(Math.min(p[1], q[1]) / CELL); ck <= Math.floor(Math.max(p[1], q[1]) / CELL); ck++) {
      const k = ci * 100000 + ck; let e = walls.get(k); if (!e) walls.set(k, (e = [])); e.push([p[0], p[1], q[0], q[1]]);
    }
  }
}
const cross = (ax, az, bx, bz, [cx, cz, dx, dz]) => {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t > 0.02 && t < 0.98 && u >= 0 && u <= 1;
};
function clear(cx, cz, x, z) { // no footprint wall between the camera and the car
  const n = Math.ceil(Math.hypot(x - cx, z - cz) / 8), done = new Set();
  for (let i = 0; i <= n; i++) {
    const px = cx + ((x - cx) * i) / n, pz = cz + ((z - cz) * i) / n;
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
      const k = (Math.floor(px / CELL) + di) * 100000 + Math.floor(pz / CELL) + dk;
      if (done.has(k)) continue; done.add(k);
      for (const e of walls.get(k) || []) if (cross(cx, cz, x, z, e)) return false;
    }
  }
  return true;
}

// the chase camera (ChaseRig: 7 to 11 m back, 2.2 to 2.9 m up, fov 55 to 72 by speed up to 83 m/s) and the player
const cam = new THREE.PerspectiveCamera(55, aspect, 0.5, 3200), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
const player = { x: 0, y: 0, z: 0, fx: 0, fz: -1, hl: 2.3, hw: 1, rx: 1, rz: 2.3 };
function place(x, z, fx, fz, speed) {
  const k = Math.min(1, speed / 83.3), d = 7 + 4 * k;
  cam.fov = 55 + 17 * k; cam.updateProjectionMatrix();
  cam.position.set(x - fx * d, 2.8 + 0.7 * k, z - fz * d); cam.lookAt(x + fx * 12, 1, z + fz * 12); cam.updateMatrixWorld();
  Object.assign(player, { x, z, fx, fz, rx: Math.abs(fx) * 2.3 + Math.abs(fz), rz: Math.abs(fz) * 2.3 + Math.abs(fx) });
  frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return pm.elements;
}
const inView = (x, y, z, r) => frustum.intersectsSphere(sph.set(sph.center.set(x, y + 1, z), r));
const BANDS = [50, 150, 300, 600, Infinity], band = (d) => BANDS.findIndex((b) => d < b);

// lane-km within r of (x, z): freeway (motorway, trunk) and street, the moving lanes (connectors left out)
function laneKm(sim, x, z, r) {
  const k = [0, 0];
  for (const L of sim.lanes) {
    if (L.conn || L.off) continue;
    for (let i = 0; i + 1 < L.x.length; i++) {
      const sl = L.cum[i + 1] - L.cum[i], n = Math.ceil(sl / 5);
      for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, px = L.x[i] + (L.x[i + 1] - L.x[i]) * t, pz = L.z[i] + (L.z[i + 1] - L.z[i]) * t; if ((px - x) ** 2 + (pz - z) ** 2 < r * r) k[L.rank >= 5 ? 0 : 1] += sl / n / 1000; }
    }
  }
  return k;
}

const parked = world.props.parked, NP = parked ? parked.x.length : 0;
const roads = engine.TrafficSim.roadsFrom(world.net), signals = engine.buildSignalInfos({ data: world.data, net: world.net, props: world.props });
function run(name, spawn, seed, steps, every, at) {
  const sim = new engine.TrafficSim({ roads, signals, groundAt: null, spawn, seed, ...fleet, ...area });
  sim.build(); sim.setPlayer(player);
  const F = far ? new engine.FarTraffic({ sim, seed: seed + 1, ...far }) : null;
  const S = { fleet: [0, 0, 0, 0, 0], far: [0, 0, 0, 0, 0], parked: [0, 0, 0, 0, 0] }, V = { fleet: 0, far: 0, parked: 0 }, D = [0, 0, 0, 0];
  let n = 0, lk = null, lkAt = null;
  for (let k = 0; k < steps; k++) {
    const [x, z, fx, fz, v] = at(k), pv = place(x, z, fx, fz, v), cx = cam.position.x, cz = cam.position.z;
    sim.setView(cx, cam.position.y, cz, pv); sim.update(1 / 30, cam.position); if (F) F.update(1 / 30, cam.position, frustum, 0);
    if (k % every || k < 900) continue;
    n++;
    const count = (src, x1, y1, z1, r) => { if (!inView(x1, y1, z1, r)) return; V[src]++; if (clear(cx, cz, x1, z1)) S[src][band(Math.hypot(x1 - x, z1 - z))]++; };
    for (const u of sim.vehicles) if (u.active) count('fleet', u.x, u.y, u.z, 2.5);
    if (F) for (let i = 0; i < F.drawn; i++) count('far', F.pos[i * 3], 0, F.pos[i * 3 + 2], 2.5);
    for (let i = 0; i < NP; i++) if ((parked.x[i] - cx) ** 2 + (parked.z[i] - cz) ** 2 < 520 * 520) count('parked', parked.x[i], 0, parked.z[i], 2);
    if (!lkAt || Math.hypot(x - lkAt[0], z - lkAt[1]) > 50) { lk = laneKm(sim, x, z, 200); lkAt = [x, z]; }
    let f = 0, s = 0, still = 0, all = 0;
    for (const u of sim.vehicles) if (u.active && (u.x - x) ** 2 + (u.z - z) ** 2 < 40000) { all++; if (u.v < 0.5) still++; if (sim.lanes[u.lane].rank >= 5) f++; else s++; }
    D[0] += lk[0] > 0.2 ? f / lk[0] : 0; D[1] += lk[1] > 0.2 ? s / lk[1] : 0; D[2] += all ? still / all : 0; D[3] += sim.vehicles.filter((u) => u.active).length;
  }
  const r1 = (x) => +x.toFixed(1), seen = Object.fromEntries(Object.entries(S).map(([k, b]) => [k, b.map((c) => r1(c / n))]));
  const tot = (k) => r1(S[k].reduce((p, c) => p + c, 0) / n);
  return { place: name, samples: n, seen: { all: r1(tot('fleet') + tot('far') + tot('parked')), fleet: tot('fleet'), far: tot('far'), parked: tot('parked') },
    frustum: { fleet: r1(V.fleet / n), far: r1(V.far / n), parked: r1(V.parked / n) }, bands: BANDS.map((b, i) => (i ? BANDS[i - 1] : 0) + (b < Infinity ? `-${b}` : '+')), byBand: seen,
    within200: { freewayPerLaneKm: r1(D[0] / n), streetPerLaneKm: r1(D[1] / n), standing: +(D[2] / n).toFixed(2) }, active: Math.round(D[3] / n), fleetSize: sim.vehicles.length, farCars: F ? F.count : 0 };
}

// the start: the map's first named start (Atlanta: Downtown, Fort Street at Edgewood), else its spawn
const st0 = (world.starts || [])[0], sp = st0 ? { x: st0.p[0], z: st0.p[1], h: st0.h } : { x: world.getSpawn().position.x, z: world.getSpawn().position.z, h: world.getSpawn().headingRad };
const f0 = [-Math.sin(sp.h), -Math.cos(sp.h)];
const res = [run(st0 ? `start ${st0.name}` : 'start', { x: sp.x, z: sp.z }, 11, SECS * 30, 30, () => [sp.x, sp.z, f0[0], f0[1], 0])];
{ // the route at 27 m/s (the first 30 s of it standing at its start, so the fleet gathers as at a start), each step 0.9 m
  const line = names.flatMap((nm, i) => routes[nm].slice(i ? 1 : 0)).map(W), S = [0];
  for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const pt = (s) => { let i = 0; while (i < line.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1), A = line[i], B = line[i + 1], L = S[i + 1] - S[i] || 1; return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, (B[0] - A[0]) / L, (B[1] - A[1]) / L]; };
  const at = (k) => (k < 900 ? [...pt(0), 0] : [...pt(((k - 900) * 27) / 30), 27]);
  res.push({ ...run(`drive ${names.join('+')}`, { x: line[0][0], z: line[0][1] }, 12, 900 + Math.floor((S.at(-1) * 30) / 27), 15, at), routeM: Math.round(S.at(-1)) });
}
const out = { city, tier, aspect: +aspect.toFixed(3), fleet: a.count ? { count: +a.count } : fleet, area, far: far || null, parkedCars: NP, src: a.src || 'src', places: res };
for (const r of res) log(`${city} ${tier} ${r.place}: seen ${r.seen.all} (fleet ${r.seen.fleet}, far ${r.seen.far}, parked ${r.seen.parked}); in the frustum fleet ${r.frustum.fleet}, far ${r.frustum.far}, parked ${r.frustum.parked}; within 200 m ${r.within200.freewayPerLaneKm} cars per lane-km of freeway, ${r.within200.streetPerLaneKm} of street, ${Math.round(r.within200.standing * 100)} % standing; ${r.active} of ${r.fleetSize} simulated active, ${r.farCars} far cars, ${NP} parked in the map`);
if (a.out) fs.writeFileSync(a.out, JSON.stringify(out, null, 1));
process.exit(0);
