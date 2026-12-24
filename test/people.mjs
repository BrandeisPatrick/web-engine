// The pedestrians: the Blender people kit (samples/public/people/) and world/People.js, world/StreetPeople.js. The files hold
// every part a person may be dressed in, inside their budgets of triangles and bytes; the clips' feet stand still on the
// ground; people walk on Chicago's sidewalks, off the carriageway but on a crossing, start a signalled crossing on WALK
// alone, step aside for a car and are never reached by one; a scatter is the same for the same seed.
// Run with the canvas shim: node --import ./test/helpers/dom-shim.mjs test/people.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MapWorld, parsePeople, PeopleCrowd, dressPerson, StreetPeople, PLACES, RBIT } from '@vibe/engine/world';
import { mulberry32 } from '../src/world/geom.js';

let failures = 0;
const check = (name, ok, got = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== '' ? `  (${got})` : ''}`); };
const read = (f) => { const b = fs.readFileSync(new URL(`../samples/public/people/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const files = { 'people.glb': 6e6, 'people-lite.glb': 4e5 };
for (const [f, most] of Object.entries(files)) check(`${f} within its download budget`, read(f).byteLength <= most, `${(read(f).byteLength / 1e6).toFixed(2)} MB`);
const kit = await parsePeople(read('people.glb')), lite = await parsePeople(read('people-lite.glb'), { lite: true });

// ------------------------------------------------------------------ dressing: every part exists, a person has a head, hands,
// hair or a hat, something above and below, shoes; near 8 to 21 thousand triangles, mid about 3, low a few hundred
for (const [name, K] of [['kit', kit], ['lite kit', lite]]) {
  const rnd = mulberry32(3), T = [[], [], [], []], bad = new Set(), looks = new Set();
  for (const place of Object.keys(PLACES)) for (let i = 0; i < 120; i++) {
    const L = dressPerson(rnd, { place, hour: (i * 7) % 24, parts: K.parts, worker: i % 15 === 0 });
    for (const n of L.parts) if (!K.parts.has(n)) bad.add(n);
    const has = (re) => L.parts.some((n) => re.test(n));
    if (!has(/^head_/) || !has(/^hands_/) || !has(/^hair_|^hat_/)) bad.add(`${place} ${i}: ${L.parts}`);
    if (!has(/^(tee|tank|shirt|polo|blouse|sweater|hoodie|suit|coat|puffer|bomber|vest|dress|maxidress)/) || !has(/^(trousers|jeans|joggers|cargo|shorts|leggings|skirt|pleated|legs|tights|maxidress)/) || !has(/^(oxford|trainer|boot|workboot|sandal|flat)/)) bad.add(`${place} ${i}: ${L.parts}`);
    looks.add(L.parts.join() + L.top.getHexString());
    for (let l = 0; l < 4; l++) T[l].push(L.parts.reduce((s, n) => { const P = K.parts.get(n); return s + (P && P[l] ? P[l][1] / 3 : 0); }, 0));
  }
  const top = (a) => Math.max(...a), mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  check(`${name}: everyone fully dressed in parts it has`, !bad.size, [...bad].slice(0, 4).join(' | '));
  check(`${name}: neighbours differ`, looks.size > 560, `${looks.size} of 600`);
  check(`${name}: triangles by level`, (K.lite || (mean(T[0]) > 8000 && mean(T[0]) < 17000 && top(T[0]) < 24000)) && top(T[1]) < 4600 && mean(T[2]) < 560 && mean(T[3]) < 150, `mean ${T.map(mean)}, most ${T.map(top)}`);
}

// ------------------------------------------------------------------ the clips: a standing foot does not slide or sink
{
  const NB = kit.bones.image.width / 3, H = THREE.DataUtils.fromHalfFloat, D = kit.bones.image.data;
  const at = (row, bone, p) => [0, 1, 2].map((r) => { const o = (row * NB + bone) * 12 + r * 4; return H(D[o]) * p[0] + H(D[o + 1]) * p[1] + H(D[o + 2]) * p[2] + H(D[o + 3]); });
  // the ball of the left foot in the rest pose (glTF frame: +Z ahead): the bone that moves it is found by its place
  const ball = [0.10, 0.012, 0.11], names = ['walk', 'stroll', 'brisk', 'senior'], foot = kit.names.indexOf('footL');
  let slide = 0, sink = 0;
  for (const n of names) {
    const c = kit.clips[n];
    for (let f = 0; f < c.frames; f++) {
      const p = at(c.row + f, foot, ball), q = at(c.row + f + 1, foot, ball), t = f / c.frames;
      sink = Math.min(sink, p[1]);
      if (t > 0.14 && t < 0.52) slide = Math.max(slide, Math.abs((q[2] - p[2]) / (c.seconds / c.frames) + c.speed)); // (on the ground: it goes back at the walk's speed)
    }
  }
  check('a standing foot goes back at the speed of the walk', slide < 0.25, `${slide.toFixed(2)} m/s off`);
  check('no foot under the ground', sink > -0.02, `${sink.toFixed(3)} m`);
}

// ------------------------------------------------------------------ the crowd's draw list
{
  const crowd = new PeopleCrowd(kit, { max: 40 }), rnd = mulberry32(5), cam = new THREE.PerspectiveCamera(62, 1.5, 0.1, 500);
  cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
  for (let i = 0; i < 30; i++) crowd.add({ look: dressPerson(rnd, { place: 'chicago', parts: kit.parts }), x: (i % 5) - 2, z: -3 - i * 4, clip: 'walk' });
  crowd.add({ look: dressPerson(rnd, { parts: kit.parts }), x: 0, z: 30, clip: 'idle' });
  for (let k = 0; k < 40; k++) crowd.update(1 / 30, cam.position);
  crowd.mesh.onBeforeRender(null, null, cam);
  const S = crowd.stats;
  check('one draw list: the people in view at their levels, those behind left out', S.drawn === 30 && S.levels[0] >= 2 && S.levels[0] <= 8 && S.levels[1] > 0 && S.levels[2] > 0 && S.levels[3] > 0 && crowd.mesh._multiDrawCount > 100, `${JSON.stringify(S)}`);
  crowd.update(0.6, cam.position); crowd.list[0].show = false; for (let k = 0; k < 20; k++) crowd.update(0.05, cam.position);
  crowd.mesh.onBeforeRender(null, null, cam);
  check('a person who leaves is no longer drawn', crowd.stats.drawn === 29);
}

// ------------------------------------------------------------------ on Chicago's streets
const map = JSON.parse(fs.readFileSync(new URL('../samples/public/chicago/map/city.json', import.meta.url), 'utf8'));
const { log } = console; for (const k of ['log', 'info', 'warn']) console[k] = () => {};
const w = new MapWorld({ scene: new THREE.Scene(), renderer: null, data: { map }, terrain: false, traffic: false, streaming: false, physics: true, filler: false });
await w.load(() => {});
console.log = log;
const car = { x: 1e6, z: 1e6, fx: 0, fz: -1, hl: 2.4, hw: 0.95, speed: 0 };
const at = w.props.signals[Math.floor(w.props.signals.length / 2)], make = () => new StreetPeople({ world: w, kit, place: 'chicago', max: 90, radius: 100, density: 2, car: () => car });
const A = make(), B = make();
car.x = at.x; car.z = at.z + 0.01; car.y = 0;
A.scatter(at.x, at.z, 9); B.scatter(at.x, at.z, 9);
const key = (s) => s.people.map((p) => `${p.x.toFixed(3)},${p.z.toFixed(3)},${p.look.parts.length}`).join(';');
check('a scatter is the same for the same seed', key(A) === key(B) && A.people.length > 30, `${A.people.length} people on ${A.walks.length} walks`);
car.x = at.x + 60; car.z = at.z; // (parked out of the way, still their centre)
const parked = () => { car.speed = 0; };
parked();
let onRoad = 0, seen = 0, wrong = 0, crossings = 0, jump = 0; const was = new Map();
let T = 0;
for (let k = 0; k < 30 * 150; k++) {
  const dt = 1 / 30; T += dt;
  w.props.updateSignals(T);
  const before = new Map(A.people.map((p) => [p, p.link && p.link.on && p.link.road]));
  A.update(dt, { x: car.x, y: 2, z: car.z });
  for (const p of A.people) {
    if (!p.show || p.dogOf) continue;
    seen++;
    if (p.link && p.link.road && p.link.on && !before.get(p)) { crossings++; if (p.link.sig && A.light(p.link) !== 0) wrong++; }
    if (!(p.link && p.link.road) && (w.raster.get(p.x, p.z) & (RBIT.ROAD | RBIT.BUILDING))) onRoad++;
    const o = was.get(p); if (o && !p.jumped && p.fade > 0.12 && Math.hypot(p.x - o[0], p.z - o[1]) > 0.35) jump++;
    was.set(p, [p.x, p.z]);
  }
}
check('off a crossing nobody stands on a carriageway or in a building', onRoad < seen * 0.004, `${onRoad} of ${seen}`);
check('signalled crossings are started on WALK alone', crossings >= 5 && wrong === 0, `${crossings} crossings, ${JSON.stringify(A.counts)}`);
check('nobody jumps from one place to another in sight', jump === 0, `${jump}`);

// ------------------------------------------------------------------ the rule for cars: driven along the sidewalks at people
let hit = 0, aside = 0, closest = Infinity;
for (let run = 0; run < 14; run++) {
  const p = A.people.filter((q) => q.show && q.walk && !q.link && !q.dogOf)[run * 2];
  if (!p) continue;
  const g = p.walk, i = Math.min(g.n - 2, Math.floor(p.s / g.step)), tx = (g.x[i + 1] - g.x[i]) / g.step, tz = (g.z[i + 1] - g.z[i]) / g.step, v = 4 + run;
  Object.assign(car, { x: p.x - tx * 22, z: p.z - tz * 22, fx: tx, fz: tz, speed: v });
  for (let k = 0; k < 200; k++) {
    car.x += tx * v / 60; car.z += tz * v / 60;
    A.update(1 / 60, { x: car.x, y: 2, z: car.z });
    for (const q of A.people) {
      if (!q.show || q.fade < 0.05) continue;
      const rx = q.x - car.x, rz = q.z - car.z, a = Math.abs(rx * car.fx + rz * car.fz), l = Math.abs(rx * -car.fz + rz * car.fx);
      if (a < car.hl && l < car.hw) hit++;
      if (a < car.hl) closest = Math.min(closest, l - car.hw);
      if (Math.abs(q.off || 0) > 0.3) aside++;
    }
  }
}
check('people step aside for the car, and none is ever reached by it', hit === 0 && aside > 0 && A.counts.cleared > 0, `closest ${closest.toFixed(2)} m, ${A.counts.cleared} taken out of its way`);
// (what the frame costs in Node, for the record)
const t0 = performance.now(); for (let k = 0; k < 300; k++) A.update(1 / 60, { x: car.x, y: 2, z: car.z });
console.log(`      ${A.people.length} people: ${((performance.now() - t0) / 300).toFixed(2)} ms a frame (Node, this machine)`);
if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
console.log('ALL PASS');
process.exit(0);
