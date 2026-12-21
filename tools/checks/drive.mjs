// Scripted drives: the player's car follows each route of a list (bake-frame waypoints [[x, z], ...]) on a city page,
// steered by pure pursuit at up to 22 m/s (slower for the turn still to make, 4 m/s2 sideways), and per route reports
//   hits   frames where the car lost more than 4 m/s at once (it struck something), with where
//   falls  frames with the car more than 1 m below the road surface under it (it fell through)
//   off    the largest distance from the route's line (m): a car that cannot follow it, or a route that is wrong
//   done   whether it reached the route's end (within 10 m) in the time allowed
//   edge   a route that ends within 16 m of the map's edge (the cities' edge wall stands 6 m in; done is 10 m short of
//          the end, so a car at speed reaches the wall as it finishes): how far, and it fails
// and the steepest grade driven and the highest float over the surface. A route list is JSON { "<name>": [[x, z], ...] }
// next to the tool (tools/checks/data/atlanta-routes.json: every freeway ramp, the Connector both ways, the street
// decks over it). The exit code is 1 when any route hits, falls or does not finish. From the bridge work in Atlanta:
// a car driving every ramp found barriers across deck ends and ramps it could not climb (docs/BUILD_STORY.md).
//   node tools/checks/drive.mjs <page | city> <routes.json> [--only=name,name] [--secs=150] [--shots=out-prefix]
//        [--time=world.walls.update] [--json=out.json] [--quality=mobile] [--query="&pilot"] [--speed=11.2]
// --speed caps the requested speed in m/s for a city drive. The default is the same 22 m/s as the freeway checks.
// --shots saves a picture halfway and at the end of each route; --time times every call of a game function (a path
// on window.__sample.game) during each drive and reports p50, p99 and max in ms. A long list holds the GPU for a
// while: on a shared machine run it in chunks of a few routes (--only), one queue ticket each (docs/CHECKS.md).
import fs from 'node:fs';
import { isMain } from '../cli.mjs';
import { openPage, parseArgs } from './lib.mjs';

/** Runs in the page: drive route wp (bake frame; `fresh` places the car at its start, else it drives on) until done,
 * `secs`, or (half) the middle of the route, where it resolves null. */
function pageDrive({ wp, secs, half, fresh, time, speed }) {
  const g = window.__sample.game, w = g.world, o = w.offset, p = g.player, vc = p.vc;
  const here = (x, z, y) => [Math.round(x + o.x), Math.round(z + o.z), +y.toFixed(1)];
  const D = window.__drive || (window.__drive = {});
  if (fresh) { // a new route: place the car at its start, facing along it
    const P = wp.map(([x, z]) => [x - o.x, z - o.z]);
    g.placeCar(P[0][0], P[0][1], Math.atan2(-(P[1][0] - P[0][0]), -(P[1][1] - P[0][1])));
    const B = w.bounds, e = P.at(-1), edge = Math.min(e[0] - B.minX, B.maxX - e[0], e[1] - B.minZ, B.maxZ - e[1]);
    Object.assign(D, { P, seg: 0, off: 0, st: { hits: 0, at: [], falls: 0, grade: 0, float: 0, top: 0, ride: { jolt: 0, pitch: 0, bottomed: 0 }, ...(edge < 16 ? { edge: +edge.toFixed(1) } : {}) }, t: [], last: null, g0: null, settle: performance.now() + 1000 });
    // the ride, every physics step: the body's vertical jolt (change of its vertical speed, m/s2), its pitch rate (rad/s)
    // and the steps a wheel ran out of travel
    const step = vc.step, R = D.st.ride; let prev = null;
    vc.step = function (dt, ...a) {
      const r = step.call(this, dt, ...a), q = this.quaternion, pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (q.w * q.x - q.y * q.z)))), vy = this.velocity.y;
      if (performance.now() >= D.settle && prev && dt > 0) {
        const j = Math.abs(vy - prev[0]) / dt, pr = Math.abs(pitch - prev[1]) / dt, at = () => here(this.position.x, this.position.z, this.position.y);
        if (j > R.jolt) { R.jolt = +j.toFixed(2); R.joltAt = at(); }
        if (pr > R.pitch) { R.pitch = +pr.toFixed(3); R.pitchAt = at(); }
        if (this.bottomed) R.bottomed++;
      }
      prev = [vy, pitch];
      return r;
    };
    D.unstep = () => { vc.step = step; };
    if (time) { // wrap the function at `time` (a path on the game) to time each call
      const keys = time.split('.'), obj = keys.slice(0, -1).reduce((v, k) => v && v[k], g), fn = obj && obj[keys.at(-1)];
      if (typeof fn !== 'function') throw new Error(`no function ${time} on the game`);
      D.unwrap = () => { obj[keys.at(-1)] = fn; };
      obj[keys.at(-1)] = (...a) => { const t = performance.now(), r = fn.apply(obj, a); D.t.push(performance.now() - t); return r; };
    }
  }
  const P = D.P, st = D.st, wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const pursue = (x, z, h, look) => { // nearest point on the line (searching on from the last segment), a target `look` m on, the speed for the turn ahead
    let best = Infinity, bj = D.seg, bt = 0;
    for (let j = Math.max(0, D.seg - 1); j < Math.min(P.length - 1, D.seg + 6); j++) {
      const a = P[j], b = P[j + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
      if (d < best) { best = d; bj = j; bt = t; }
    }
    D.seg = bj; D.off = Math.max(D.off, best);
    let j = bj, t = bt, left = look, tx, tz;
    for (;;) { const a = P[j], b = P[j + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = (1 - t) * L;
      if (r >= left || j + 2 >= P.length) { const u = Math.min(1, t + left / L); tx = a[0] + (b[0] - a[0]) * u; tz = a[1] + (b[1] - a[1]) * u; break; }
      left -= r; j++; t = 0; }
    // the turn still to make within 40 m, from where the car points (heading h): counted from the segment's start, a
    // bend half driven fell out of it and the car floored it with the wheel still turned (park-viaduct-south's jog)
    let turn = 0, dist = 0, prev = h + Math.PI;
    for (let i = bj; i + 1 < P.length && dist < 40; i++) { const a = Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); turn += Math.abs(wrap(a - prev)); prev = a; dist += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) * (i === bj ? 1 - bt : 1); }
    const end = P[P.length - 1];
    return { tx, tz, vmax: Math.max(7, Math.min(22, Math.sqrt(4 * Math.max(dist, 10) / Math.max(turn, 1e-3)))), done: bj === P.length - 2 && Math.hypot(end[0] - x, end[1] - z) < 10 };
  };
  const orig = p.drive.bind(p);
  let done = false;
  p.drive = () => {
    const x = vc.position.x, z = vc.position.z, v = Math.abs(vc.speed || 0), q = pursue(x, z, vc.heading, Math.max(7, 0.7 * v));
    if (q.done) done = true;
    const err = wrap(Math.atan2(-(q.tx - x), -(q.tz - z)) - vc.heading), vmax = Math.min(speed, Math.abs(err) > 0.5 ? 7 : q.vmax);
    orig({ throttle: done ? 0 : v < vmax ? 1 : 0, brake: done ? 1 : v > vmax + 2 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -err * 2)), handbrake: false });
  };
  return (async () => {
    const t0 = performance.now();
    try {
      while (!done && performance.now() - t0 < secs * 1000) {
        await new Promise((r) => requestAnimationFrame(r));
        const x = vc.position.x, y = vc.position.y, z = vc.position.z, v = Math.abs(vc.speed || 0), now = performance.now();
        if (now < D.settle) { D.last = v; continue; } // the car settles on its wheels after the placement
        if (!D.g0) D.g0 = [x, y, z]; else { const d = Math.hypot(x - D.g0[0], z - D.g0[2]); if (d >= 5) { const gr = Math.abs(y - D.g0[1]) / d; if (gr > st.grade) { st.grade = +gr.toFixed(3); st.gradeAt = here(x, z, y); } D.g0 = [x, y, z]; } }
        const dev = y - w.getGroundHeight(x, z, y, 1.6);
        if (dev > st.float) { st.float = +dev.toFixed(2); st.floatAt = here(x, z, y); }
        if (dev < -1) st.falls++;
        if (D.last - v > 4) { st.hits++; st.at.push([...here(x, z, y), +D.last.toFixed(1), +v.toFixed(1)]); }
        D.last = v; st.top = Math.max(st.top, +v.toFixed(1));
        if (half && D.seg + 1 >= P.length / 2) break;
      }
    } finally { p.drive = orig; }
    if (half && !done) return null;
    D.unstep();
    if (D.unwrap) D.unwrap();
    const T = [...D.t].sort((a, b) => a - b), q = (f) => +T[Math.floor(f * (T.length - 1))].toFixed(3);
    const r = { ...st, off: +D.off.toFixed(1), done, end: here(vc.position.x, vc.position.z, vc.position.y).slice(0, 2), ...(T.length ? { timed: { calls: T.length, p50: q(0.5), p99: q(0.99), max: q(1) } } : {}) };
    window.__drive = null;
    return r;
  })();
}

/** Drive the routes on one page load; resolves { name: result }. */
export async function drive(pageId, routes, { only, secs = 150, shots, time, quality = 'desktop', query = '', speed = 22 } = {}) {
  if (!(speed > 0 && speed <= 22)) throw new RangeError('speed must be positive and at most 22 m/s');
  const { page, errors, close } = await openPage(pageId, `autostart=1&quality=${quality}&notraffic${query}`);
  const out = {};
  try {
    for (const [name, wp] of Object.entries(routes)) {
      if (only && !only.includes(name)) continue;
      let r = null;
      if (shots) { r = await page.evaluate(pageDrive, { wp, secs, speed, half: true, fresh: true, time }); await page.screenshot({ path: `${shots}-${name}-mid.jpg`, type: 'jpeg', quality: 80 }); }
      if (!r) r = await page.evaluate(pageDrive, { wp, secs, speed, half: false, fresh: !shots, time });
      if (shots) await page.screenshot({ path: `${shots}-${name}-end.jpg`, type: 'jpeg', quality: 80 });
      out[name] = r;
      console.log(line(name, r));
    }
    if (errors.length) console.log('page errors:', errors.slice(0, 3).join(' | '));
  } finally { await close(); }
  return out;
}

/** One route's summary line. */
export const line = (name, r) => `${name.padEnd(28)} hits ${r.hits}${r.hits ? ` at ${JSON.stringify(r.at)}` : ''}  off ${r.off}  falls ${r.falls}  done ${r.done}  end ${r.end}  grade ${(r.grade * 100).toFixed(0)} %  top ${r.top} m/s  ride: jolt ${r.ride.jolt} m/s2 at ${r.ride.joltAt}, pitch ${r.ride.pitch} rad/s at ${r.ride.pitchAt}, bottomed ${r.ride.bottomed}${r.edge != null ? `  ends ${r.edge} m from the map's edge` : ''}${r.timed ? `  timed ${JSON.stringify(r.timed)}` : ''}`;

if (isMain(import.meta.url)) {
  const a = parseArgs(), [pageId, file] = a._;
  if (!file) { console.log('usage: node tools/checks/drive.mjs <page | city> <routes.json> [--only=a,b] [--secs=150] [--shots=prefix] [--time=path] [--json=out.json] [--quality=mobile] [--query="&pilot"] [--speed=11.2]'); process.exit(1); }
  const res = await drive(pageId, JSON.parse(fs.readFileSync(file, 'utf8')), { only: a.only ? String(a.only).split(',') : null,
    secs: +a.secs || 150, shots: a.shots, time: a.time, quality: a.quality, query: a.query, speed: a.speed == null ? 22 : +a.speed });
  if (a.json) fs.writeFileSync(a.json, JSON.stringify(res, null, 1));
  const bad = Object.entries(res).filter(([, r]) => r.hits || r.falls || !r.done || r.edge != null).map(([n]) => n);
  console.log(bad.length ? `${bad.length} of ${Object.keys(res).length} route(s) hit, fell, did not finish or end at the map's edge: ${bad.join(', ')}` : `all ${Object.keys(res).length} route(s) clean`);
  process.exit(bad.length ? 1 : 0);
}
