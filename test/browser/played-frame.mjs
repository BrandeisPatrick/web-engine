// The played frame (`npm run check:full`): the two city demos as a player gets them, timed by their frame intervals.
// `npm run perf` times GPU-synchronised renders, so it cannot see a main thread that waits on the GPU in the middle of
// a frame; this can. It came from a stall that made nyc-night's played frame 16 ms for 9 ms of GPU work: three read
// the unpack pixel-store state with gl.getParameter on every partial texture upload, a round trip to the GPU process
// each time (src/core/PixelStoreShadow.js now answers those reads).
//
// Per page (bench/budgets.json "played"): the production build (dist/, built first when it is missing or older than a
// source file) served as static files, headless Chrome on the real GPU with vsync and the frame-rate limit off (a
// frame then takes as long as its work), 1920x1080 at DPR 1, `?autostart=1&quality=desktop`, played from the start:
// the throttle is held from the start, so the car drives (nyc-night: down 7th Avenue toward Times Square; miami-drive:
// past 22 m/s, where its motion blur comes on) through the whole run. After `warm` ms of play the rAF intervals over
// `window` ms give the median, held to the page's budget, and the p95, reported only (with vsync off it measures
// frame pacing under GPU back-pressure, not heavy frames). From ready to the end, the hitches a player sees: no frame
// may be longer than the page's `longest` budget (ms); the longest frame and when it fell are reported, with the
// camera's top speed (m/s over half a second). Also counted in that window, by a wrapper on the WebGL2 prototype installed before the page's
// scripts (so a call the shadow answers is not counted): gl.getParameter round trips for the unpack pixel-store state,
// which must be 0, and the other calls that read state back from the context (getParameter of anything else,
// getError, readPixels, checkFramebufferStatus, get*Parameter, clientWaitSync, getBufferSubData, finish), reported per
// frame (the profiler's GPU timer reads, GPU_DISJOINT_EXT and getQueryParameter, are answered without a wait).
// Shader compiles and program links (the same wrapper, on compileShader and linkProgram) are counted over
// a longer period: from the moment the page reports ready (the loading screen closed, play started) to the end of the
// window, so the `warm` ms of play are in it. Any one fails the check, and the three.js programs made in that period are
// named (renderer.info.programs: the material's name, else its program cache key): a program first drawn in play is
// compiled in the middle of a frame, the stutter engine.warmUp() exists to prevent (draw it behind the loading screen).
// Takes about 30 s. Run it through the machine's GPU lock when other GPU jobs share the machine: their load moves the
// intervals.
//   node test/browser/played-frame.mjs [page ...] [--json]
// Exit code: 0 within budget, 1 over budget, a round trip, a compile in play, an error or a page that did not load.
//
// --route[=s] (investigation, no budget): smoothness in motion. Each page is driven for s seconds (default 60) by an
// autopilot along its streets (turns, up to 24 m/s, across streaming tiles; routeSetup below) with vsync ON, the frames
// a 60 Hz screen shows. Every frame is recorded: its interval, the tick's main-thread time split by system and by
// part (fixed steps, streaming, traffic, vegetation, culling, lights, render submit, occlusion), draw calls, heap
// (drops over 1 MB: garbage collections) and the GPU timer where the profiler has one (on ANGLE over Metal it brackets
// submission, not GPU work: approximate). Per page: median, p95, p99, longest, frames over 25, 33 and 50 ms (over25PerMin;
// over50: the hitches of the 30 standard), missed30Pct (intervals over 41.7 ms, 1.25 x 33.3: a tick of the 30 cap missed),
// the mean split, the split of the worst 1 %, and the ten worst frames with what ran in them. --trace adds a Chrome
// trace of the drive (V8's CPU samples, GC, long tasks) and heap allocation sampling: the functions in each worst
// frame and what the drive allocated (tracing costs time: use its numbers for causes, not for the table).
// --quality=mobile drives the phone tier; --out=<file> writes the JSON (per frame intervals included). --size=WxH
// drives at another window size (3440x1440 is the owner's display); the adaptive render scale is reported (held
// scale, its steps and the frame each cost). --scale=s pins the render scale (adaptive off), --novsync turns vsync and
// the frame cap off (GPU cost shows as frame time), --shots=<dir> saves a picture standing and 20 s into the drive.
// --fps=30|0 drives that frame-rate cap (Engine "Frame rate"; the default, as every measuring script, is
// uncapped): the cap, late ticks (over 1.2 x the cap's period), even ticks
// (within 2 ms of it) and simulated seconds per second (1: the simulation keeps real time).
//   node test/browser/played-frame.mjs --route [page ...] [--trace] [--quality=mobile] [--size=WxH] [--scale=s]
//     [--novsync] [--shots=dir] [--fps=30|0] [--out=file.json]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { repoRoot, headlessArgs, parseArgs, launchChrome, watchErrors, loadSample, withTimeout, onSignals, formatTable } from './playwright.config.mjs';

const args = parseArgs();
const cfg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench', 'budgets.json'), 'utf8')).played;
const pages = args._.length ? args._ : Object.keys(cfg.pages);
for (const p of pages) if (!cfg.pages[p]) { console.error(`[played-frame] unknown page '${p}' (bench/budgets.json played: ${Object.keys(cfg.pages).join(', ')})`); process.exit(1); }
const [W, H] = ((args.route && args.size) || cfg.size).split('x').map(Number); // --route --size=WxH: another screen
const dist = path.join(repoRoot, 'dist');

// ------------------------------------------------------------------------------------------- production build
/** Newest modification time (ms) of a file under `dir`, skipping folders named in `skip`. */
function newest(dir, skip) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!skip.has(p)) t = Math.max(t, newest(p, skip)); } else t = Math.max(t, fs.statSync(p).mtimeMs);
  }
  return t;
}
const builtAt = fs.existsSync(path.join(dist, 'index.html')) ? fs.statSync(path.join(dist, 'index.html')).mtimeMs : 0;
const sourceAt = Math.max(newest(path.join(repoRoot, 'src'), new Set()), newest(path.join(repoRoot, 'samples'), new Set([path.join(repoRoot, 'samples', 'public')])));
if (builtAt < sourceAt) {
  console.log(`[played-frame] ${builtAt ? 'dist/ is older than the sources' : 'no dist/'}: npm run build`);
  execSync('npm run build', { cwd: repoRoot, stdio: 'inherit' });
}

// ------------------------------------------------------------------------------------------------ static server
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p.startsWith(dist) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(dist) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// ------------------------------------------------------------------------------------------------ in-page parts
// before the page's scripts: count the synchronous WebGL calls that reach the context while __played.on, and the shader
// compiles and program links while __played.late is set
function countSyncCalls() {
  const S = window.__played = { on: false, unpack: 0, other: {}, late: null };
  const UNPACK = new Set([0x0cf2, 0x0cf3, 0x0cf4, 0x806d, 0x806e]); // ROW_LENGTH, SKIP_ROWS, SKIP_PIXELS, SKIP_IMAGES, IMAGE_HEIGHT
  const SYNC = ['getParameter', 'getError', 'readPixels', 'checkFramebufferStatus', 'getProgramParameter', 'getShaderParameter',
    'getQueryParameter', 'getSyncParameter', 'clientWaitSync', 'getBufferSubData', 'getFramebufferAttachmentParameter', 'finish'];
  for (const G of [window.WebGL2RenderingContext && WebGL2RenderingContext.prototype]) {
    if (!G) continue;
    for (const n of SYNC) {
      const o = G[n]; if (typeof o !== 'function') continue;
      G[n] = function (p) {
        if (S.on) {
          if (n === 'getParameter' && UNPACK.has(p)) S.unpack++;
          else { const k = n === 'getParameter' ? `getParameter(0x${Number(p).toString(16)})` : n; S.other[k] = (S.other[k] || 0) + 1; }
        }
        return o.apply(this, arguments);
      };
    }
    for (const n of ['compileShader', 'linkProgram']) {
      const o = G[n];
      G[n] = function () {
        if (S.late) { S.late[n]++; if (S.late.at && n === 'linkProgram') S.late.at.push([performance.now(), new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().replace(/\(?https?:\/\/[^/]+\//, '(')).join(' < ')]); }
        return o.apply(this, arguments);
      };
    }
  }
}
// from ready: every rAF time and the camera's position (its top speed: the drive reached the speeds play reaches)
function playStart() {
  const S = window.__played, cam = window.__sample.engine.camera, v = new cam.position.constructor();
  S.late = { compileShader: 0, linkProgram: 0, programs: new Set(window.__sample.engine.renderer.info.programs) };
  S.all = []; S.pos = [];
  const f = () => { if (!S.all) return; S.all.push(performance.now()); cam.getWorldPosition(v); S.pos.push(v.x, v.y, v.z); requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
// the window: rAF intervals for `ms`, with the calls counted; then the whole run's frame times and top speed
function playWindow(ms) {
  return new Promise((resolve) => {
    const S = window.__played, t = [], end = performance.now() + ms;
    S.unpack = 0; S.other = {}; S.on = true;
    const f = (x) => { t.push(performance.now()); if (t.at(-1) < end) requestAnimationFrame(f); else { S.on = false; done(); } };
    const done = () => {
      const e = window.__sample.engine, gl = e.renderer.getContext();
      const late = { ...S.late, programs: e.renderer.info.programs.filter((p) => !S.late.programs.has(p)).map((p) => p.name || p.cacheKey.slice(0, 100)) };
      const all = S.all, P = S.pos;
      let top = 0; // m/s over half-second spans
      for (let i = 0, j = 0; i < all.length; i++) {
        while (all[i] - all[j] > 500) j++;
        const dt = (all[i] - all[j]) / 1000;
        if (dt > 0.3) top = Math.max(top, Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]) / dt);
      }
      const play = all.slice(1).map((x, i) => x - all[i]);
      S.late = null; S.all = null;
      resolve({ t, play, top, unpack: S.unpack, other: S.other, late, buffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, shadow: !!e.pixelStore, pixelRatio: e.pixelRatio });
    };
    requestAnimationFrame(f);
  });
}

// ------------------------------------------------------------------------------------------- the route (--route)
// After ready: the car is put on a street route (the drivable streets joined where they share a vertex, from the one
// nearest the start, straight on at junctions and a turn, alternately right and left, every 220 m or so, never into a
// dead end or within 60 m of the map's edge, in the inner right lane of a two-way street) and an autopilot drives it in
// place of the keys (pure pursuit; up to 24 m/s, slowing for the corners ahead and stopping short of a vehicle on the
// line); under 3 m/s for 2.5 s (a jam) or 12 m off the line, it is put back on the route 60 m on (counted: a reset
// jumps the camera). Every tick is timed by part: the engine's
// systems (their ms, as the profiler folds them), the fixed steps ('sim') and the render, and within them parts of
// the world and the car wrapped here (nothing is added to the engine). The record starts at go() and the
// performance mark 'route' (the trace's clock).
function routeSetup({ sec, scale }) {
  const SM = window.__sample, E = SM.engine, G = SM.game, W = G.world, P = E.profiler, B = W.bounds;
  const OK = /^(primary|secondary|tertiary|residential|trunk|unclassified|living_street)$/;
  const R = W.data.roads.filter((r) => r && r.p && r.p.length > 1 && OK.test(r.c));
  const at = new Map(), K = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  R.forEach((r, ri) => r.p.forEach((p, i) => { const k = K(p[0], p[1]); if (!at.has(k)) at.set(k, []); at.get(k).push([ri, i]); }));
  const inside = (p, m) => p[0] > B.minX + m && p[0] < B.maxX - m && p[1] > B.minZ + m && p[1] < B.maxZ - m;
  const moves = ([x, z]) => { // [road, vertex, +1 | -1] leaving the vertex at (x, z)
    const out = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ri, i] of at.get(K(x + a, z + b)) || []) {
      const r = R[ri], p = r.p[i];
      if (Math.hypot(p[0] - x, p[1] - z) > 1.5) continue;
      if (i + 1 < r.p.length) out.push([ri, i, 1]);
      if (i > 0 && !r.o) out.push([ri, i, -1]);
    }
    return out;
  };
  const end = ([ri, i, d]) => R[ri].p[i + d];
  const dir = ([ri, i, d]) => { const a = R[ri].p[i], b = R[ri].p[i + d], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  const turn = (u, v) => Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); // + right
  const next = (m) => { const u = dir(m); return moves(end(m)).map((n) => ({ m: n, t: turn(u, dir(n)) })).filter((o) => Math.abs(o.t) < 2.4); };
  const open = (m) => { // straight on from m for 150 m: inside the map, no dead end
    for (let len = 0, n = 0; len < 150; n++) {
      if (n > 80 || !inside(end(m), 60)) return false;
      len += dir(m)[2];
      const c = next(m).sort((a, b) => Math.abs(a.t) - Math.abs(b.t))[0];
      if (!c) return false;
      m = c.m;
    }
    return true;
  };
  // the start: the drivable segment nearest the car, the way it points
  const c0 = G.player.vc, hx = -Math.sin(c0.heading), hz = -Math.cos(c0.heading);
  let cur = null, bd = Infinity;
  R.forEach((r, ri) => { for (let i = 0; i < r.p.length - 1; i++) for (const d of r.o ? [1] : [1, -1]) {
    const m = [ri, d > 0 ? i : i + 1, d], a = r.p[m[1]], u = dir(m), t = Math.max(0, Math.min(u[2], (c0.position.x - a[0]) * u[0] + (c0.position.z - a[1]) * u[1]));
    const dd = Math.hypot(a[0] + u[0] * t - c0.position.x, a[1] + u[1] * t - c0.position.z) + (u[0] * hx + u[1] * hz < 0.3 ? 50 : 0);
    if (dd < bd && inside(a, 60) && open(m)) { bd = dd; cur = m; }
  } });
  // the walk: vertices with their segment's direction and the right-hand offset
  const pts = [], seen = new Set(), LEN = sec * 22 + 300;
  let dist = 0, since = 0, side = 1, turns = 0;
  const back = []; // the junctions passed, with the moves not taken: a walk that runs out goes back to the last one
  { const a = R[cur[0]].p[cur[1]], u = dir(cur); pts.push([a[0], a[1], u[0], u[1], R[cur[0]].o ? 0 : 1.7]); }
  for (let it = 0; dist < LEN && it < 20000; it++) {
    const r = R[cur[0]], b = end(cur), u = dir(cur);
    pts.push([b[0], b[1], u[0], u[1], r.o ? 0 : 1.7]);
    dist += u[2]; since += u[2]; seen.add(K(b[0], b[1]));
    const c = next(cur).filter((o) => open(o.m));
    if (!c.length) {
      while (back.length && !back.at(-1).rest.length) back.pop();
      if (!back.length) break;
      const j = back.at(-1); pts.length = j.n; ({ dist, since, side, turns } = j); cur = j.rest.shift();
      continue;
    }
    const fresh = c.filter((o) => !seen.has(K(...end(o.m)))), pool = fresh.length ? fresh : c;
    let pick = since > 220 ? pool.filter((o) => Math.abs(o.t) > 0.9 && Math.abs(o.t) < 2.2).sort((a, b) => side * (b.t - a.t))[0] : null;
    if (pick) { since = 0; side = -side; turns++; } else pick = pool.sort((a, b) => Math.abs(a.t) - Math.abs(b.t))[0];
    back.push({ n: pts.length, dist, since, side, turns, rest: c.filter((o) => o !== pick).map((o) => o.m) });
    cur = pick.m;
  }
  // dense line every 2 m, offset to the right of each segment
  const X = [], Z = [], S = [];
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz, ux, uz, off] = pts[k], l = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < l; s += 2) { X.push(ax + ux * s - uz * off); Z.push(az + uz * s + ux * off); S.push((S.length ? S.at(-1) : 0) + (S.length ? Math.hypot(X.at(-1) - X.at(-2), Z.at(-1) - Z.at(-2)) : 0)); }
  }
  const place = (k) => { const j = Math.min(X.length - 2, k); G.placeCar(X[j], Z[j], Math.atan2(-(X[j + 1] - X[j]), -(Z[j + 1] - Z[j]))); G.rig.snap(); };
  place(0);

  // the autopilot, after the keys are read (VehicleInput.update)
  const st = { go: false, si: 0, stuck: 0, resets: 0, T: 0, top: 0, track: [], resetAt: [] }; // track: [s, x, z, m/s, route m] every 0.5 s
  const inp = G.input, iu = inp.update, hits = [];
  inp.update = function (dt, car) {
    iu.call(this, dt, car);
    const c = G.player.vc, px = c.position.x, pz = c.position.z, fx = -Math.sin(c.heading), fz = -Math.cos(c.heading), v = Math.abs(c.speed);
    this.handbrake = false; this.reset = false;
    if (!st.go) { this.throttle = 0; this.brake = 1; this.steer = 0; return this; }
    st.T += dt || 0; st.top = Math.max(st.top, v);
    if (st.T >= st.track.length / 2) st.track.push([+st.T.toFixed(1), Math.round(px), Math.round(pz), +v.toFixed(1), Math.round(S[st.si])]);
    let si = st.si, b2 = Infinity;
    for (let j = st.si; j < Math.min(X.length, st.si + 30); j++) { const d2 = (X[j] - px) ** 2 + (Z[j] - pz) ** 2; if (d2 < b2) { b2 = d2; si = j; } }
    st.si = si;
    let k = si; while (k < X.length - 1 && S[k] - S[si] < 6 + 0.45 * v) k++;
    const tx = X[k] - px, tz = Z[k] - pz;
    this.steer = Math.max(-1, Math.min(1, 2.5 * Math.atan2(fx * tz - fz * tx, fx * tx + fz * tz)));
    let allow = k >= X.length - 1 ? 0 : 24; // the slowest corner within 70 m (5 m/s² across, 5 m/s² braking)
    for (let j = si; j < X.length - 6 && S[j] - S[si] < 70; j += 2) {
      let d = Math.abs(Math.atan2(Z[j + 6] - Z[j + 5], X[j + 6] - X[j + 5]) - Math.atan2(Z[j + 1] - Z[j], X[j + 1] - X[j]));
      if (d > Math.PI) d = 2 * Math.PI - d;
      allow = Math.min(allow, Math.sqrt((d > 0.05 ? 50 / d : 576) + 10 * (S[j] - S[si])));
    }
    const T = W.traffic; // a vehicle on the line ahead: stop 6 m short of it
    if (T) for (let j = si + 2; j < X.length && S[j] - S[si] < 8 + 1.2 * v; j += 2) {
      hits.length = 0; T.queryColliders(X[j], Z[j], 1.5, hits);
      if (hits.some((h) => X[j] > h.minX - 1 && X[j] < h.maxX + 1 && Z[j] > h.minZ - 1 && Z[j] < h.maxZ + 1)) { allow = Math.min(allow, Math.sqrt(Math.max(0, 10 * (S[j] - S[si] - 6)))); break; }
    }
    this.throttle = v < allow - 1 ? 1 : v < allow ? 0.4 : 0;
    this.brake = v > allow + 1 ? Math.min(1, (v - allow) / 4) : 0;
    st.stuck = v < 3 && st.T > 3 ? st.stuck + (dt || 0) : 0;
    if (st.stuck > 2.5 || b2 > 144) { st.resetAt.push([+st.T.toFixed(1), st.stuck > 2.5 ? 'stuck' : 'off']); place(si + 30); st.resets++; st.stuck = 0; }
    return this;
  };

  // the timers: parts wrapped on their instances, summed per tick
  const acc = {}, parts = [];
  const wrap = (o, m, key) => {
    if (!o || typeof o[m] !== 'function') return;
    const f = o[m]; parts.push(key); acc[key] = 0;
    o[m] = function () { const t0 = performance.now(); try { return f.apply(this, arguments); } finally { acc[key] += performance.now() - t0; } };
  };
  const pr = W.props;
  wrap(G.player, 'fixedUpdate', 'car.physics'); wrap(G.loose, 'step', 'car.looseProps'); wrap(G.player, 'update', 'car.visual'); wrap(G.rig, 'update', 'car.cameraRig'); wrap(G.sound, 'update', 'car.sound');
  wrap(W.streamer, 'update', 'world.streaming'); wrap(W.atmo, 'update', 'world.atmosphere'); wrap(W.waterfront, 'update', 'world.waterfront');
  wrap(pr, 'update', 'world.props'); wrap(pr && pr.trees, 'update', 'world.props.vegetation'); wrap(pr, 'updateCulling', 'world.props.culling'); wrap(pr && pr.lightPool, 'update', 'world.props.lamps');
  for (const pl of W.plugins) wrap(pl, 'update', `world.plugin.${pl.name || 'unnamed'}`);
  wrap(W.traffic, 'update', 'world.traffic'); wrap(W.clustered, 'update', 'world.clusteredLights');
  wrap(G.dress, 'update', 'fx.dress'); wrap(G.postfx, 'render', 'render.postfx');
  const sys = E.systems.map((s) => s.__name), info = E.renderer.info, gq = () => P.gpu.get('frame');
  const cols = ['t', 'tick', 'sim', ...sys.map((s) => `sys.${s}`), 'render', 'render.occlusion', ...parts, 'calls', 'tris', 'heapMB', 'gpu', 'speed', 'steps', 'streamMB', 'tileCommits', 'programs', 'renderScale', 'pixelRatio', 'fps'];
  if (scale) { E.adaptive = false; E.setRenderScale(scale); } // --scale: held, adaptive resolution off
  // one preallocated buffer (the record makes no garbage of its own)
  const NC = cols.length, cap = sec * 400, buf = new Float64Array(cap * NC), occ = W.occlusion, Ss = W.streamer && W.streamer.stats;
  let n = 0, t0m = 0, gn = 0, commits = 0;
  const progs = new Set(info.programs); // programs made from here on (the settle at the route's start included)
  const tick = E.tick;
  E.tick = function (dt) {
    if (!st.go || n >= cap) return tick.call(this, dt);
    for (const k of parts) acc[k] = 0;
    const a = performance.now();
    tick.call(this, dt);
    const ms = performance.now() - a, g = gq(), c = Ss ? Ss.builds + Ss.upgrades : 0;
    let o = n++ * NC;
    buf[o++] = a - t0m; buf[o++] = ms; buf[o++] = P.cpu.get('sim').last;
    for (const s of E.systems) buf[o++] = s.__ms;
    buf[o++] = P.cpu.get('render').last; buf[o++] = occ ? occ.stats.ms : 0;
    for (const k of parts) buf[o++] = acc[k];
    buf[o++] = info.render.calls; buf[o++] = info.render.triangles; buf[o++] = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0;
    buf[o++] = g && g.n !== gn ? g.last : -1; if (g) gn = g.n;
    buf[o++] = Math.abs(G.player.vc.speed); buf[o++] = E.substeps; buf[o++] = Ss ? Ss.bytesThisFrame / 1048576 : 0; buf[o++] = c - commits; buf[o++] = info.programs.length; buf[o++] = E.renderScale; buf[o++] = E.pixelRatio; buf[o++] = E.targetFps;
    commits = c;
  };
  window.__played.late = { compileShader: 0, linkProgram: 0, at: [] }; // compiles and links from here on (countSyncCalls), each link's time and caller
  window.__route = {
    go() { place(0); t0m = performance.now(); performance.mark('route'); commits = Ss ? Ss.builds + Ss.upgrades : 0; st.go = true; },
    stop() {
      st.go = false;
      const rows = []; for (let i = 0; i < n; i++) rows.push(Array.from(buf.subarray(i * NC, i * NC + NC)));
      return { cols, rows, resets: st.resets, resetAt: st.resetAt, track: st.track, routeM: Math.round(S.at(-1)), driven: Math.round(S[st.si]), turns, top: st.top, gpuApprox: P.gpuApprox, tier: G.Q.tier, frameRate: E.frameRate, fixedDt: E.fixedDt,
        late: { ...window.__played.late, programs: info.programs.filter((p) => !progs.has(p)).map((p) => p.name || p.cacheKey.slice(0, 100)), at: window.__played.late.at.map(([t, w]) => [+((t - t0m) / 1000).toFixed(2), w]) } };
    },
  };
  return { routeM: Math.round(S.at(-1)), turns, start: [Math.round(X[0]), Math.round(Z[0])] };
}

// percentiles and the frame list of a route run: frame k is the interval from tick k to tick k+1 (what the player sees),
// tick k's work at its start and the rest ("outside": GC and tasks between ticks, the wait for the GPU) after it
function routeSummary(id, r) {
  const C = Object.fromEntries(r.cols.map((c, i) => [c, i])), rows = r.rows, n = rows.length - 1;
  const col = (c) => rows.slice(0, n).map((x) => x[C[c]]);
  const iv = rows.slice(0, n).map((x, k) => rows[k + 1][0] - x[0]), s = [...iv].sort((a, b) => a - b), q = (p) => s[Math.min(n - 1, Math.floor(p * n))];
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), dur = (rows[n][0] - rows[0][0]) / 1000;
  const timing = r.cols.filter((c) => c === 'tick' || c === 'sim' || c === 'render' || /^(sys|car|world|fx|render)\./.test(c));
  const heap = col('heapMB'), gc = [];
  for (let k = 1; k < n; k++) if (heap[k] < heap[k - 1] - 1) gc.push({ at: +(rows[k][0] / 1000).toFixed(2), freedMB: +(heap[k - 1] - heap[k]).toFixed(1), frameMs: +iv[k - 1].toFixed(1) });
  const gpu = col('gpu').filter((x) => x >= 0);
  const order = iv.map((x, k) => k).sort((a, b) => iv[b] - iv[a]);
  const worst = order.slice(0, 10).map((k) => {
    const x = rows[k], parts = timing.filter((c) => c !== 'tick').map((c) => [c, x[C[c]]]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { k, at: +(x[0] / 1000).toFixed(2), ms: +iv[k].toFixed(1), tick: +x[C.tick].toFixed(1), outside: +(iv[k] - x[C.tick]).toFixed(1), parts: Object.fromEntries(parts.map(([c, v]) => [c, +v.toFixed(1)])),
      streamMB: +x[C.streamMB].toFixed(1), tileCommits: x[C.tileCommits], gcMB: k > 0 && heap[k] < heap[k - 1] - 1 ? +(heap[k - 1] - heap[k]).toFixed(1) : 0, calls: x[C.calls], speed: +x[C.speed].toFixed(0), steps: x[C.steps] };
  });
  const p99set = order.slice(0, Math.max(1, Math.round(n / 100)));
  return {
    page: id, tier: r.tier, frames: n, track: r.track, resetAt: r.resetAt, seconds: +dur.toFixed(1), routeM: r.routeM, drivenM: r.driven, turns: r.turns, resets: r.resets, topSpeed: +r.top.toFixed(1),
    medianMs: +q(0.5).toFixed(2), p95Ms: +q(0.95).toFixed(2), p99Ms: +q(0.99).toFixed(2), longestMs: +s[n - 1].toFixed(1),
    tickMs: (() => { const t = col('tick').sort((a, b) => a - b); return { p50: +t[n >> 1].toFixed(2), p99: +t[Math.floor(n * 0.99)].toFixed(2), max: +t[n - 1].toFixed(1) }; })(),
    missedPct: +(100 * iv.filter((x) => x > 20.8).length / n).toFixed(1), // over 1.25 x 16.7 ms: a refresh missed (vsync on)
    over25: iv.filter((x) => x > 25).length, over33: iv.filter((x) => x > 33).length, over25PerMin: +(iv.filter((x) => x > 25).length / dur * 60).toFixed(1),
    over50: iv.filter((x) => x > 50).length, missed30Pct: +(100 * iv.filter((x) => x > 41.7).length / n).toFixed(1), // the 30 standard: a hitch; over 1.25 x 33.3 ms, a tick missed
    meanMs: Object.fromEntries(timing.map((c) => [c, +mean(col(c)).toFixed(3)])),
    worst1pctMeanMs: Object.fromEntries([['interval', +mean(p99set.map((k) => iv[k])).toFixed(2)], ...timing.map((c) => [c, +mean(p99set.map((k) => rows[k][C[c]])).toFixed(2)])]),
    outsideMeanMs: +mean(iv.map((x, k) => x - rows[k][C.tick])).toFixed(2),
    gpuMs: gpu.length ? { mean: +mean(gpu).toFixed(2), p99: +[...gpu].sort((a, b) => a - b)[Math.floor(gpu.length * 0.99)].toFixed(2), approx: r.gpuApprox } : null,
    calls: { mean: Math.round(mean(col('calls'))), max: Math.max(...col('calls')) }, trianglesM: +(mean(col('tris')) / 1e6).toFixed(2),
    heapMB: { start: +heap[0].toFixed(1), end: +heap[n - 1].toFixed(1), max: +Math.max(...heap).toFixed(1) }, gc: { count: gc.length, freedMB: +gc.reduce((a, g) => a + g.freedMB, 0).toFixed(0), list: gc },
    adaptive: (() => { // render scale x pixel ratio per frame: where it starts and settles, each step and its frame
      const k = rows.map((x) => +(x[C.renderScale] * x[C.pixelRatio]).toFixed(3)), steps = [];
      for (let i = 1; i < n; i++) if (k[i] !== k[i - 1]) steps.push({ at: +(rows[i][0] / 1000).toFixed(1), from: k[i - 1], to: k[i], frameMs: +iv[i].toFixed(1), nextMs: +(iv[i + 1] || 0).toFixed(1) });
      const last = k.at(-1), since = steps.length ? steps.at(-1).at : 0;
      return { start: k[0], end: last, heldFromS: since, steps, meanScale: +(k.reduce((a, b) => a + b, 0) / k.length).toFixed(3) };
    })(),
    frameRate: (() => { // --fps: the cap per frame (0 uncapped: 60 Hz), late = over 1.2 x its period, even = within 2 ms of it
      const cap = col('fps'), per = cap.map((f) => 1000 / (f || 60));
      return { mode: r.frameRate, latePct: +(100 * iv.filter((x, i) => x > 1.2 * per[i]).length / n).toFixed(1),
        evenPct: +(100 * iv.filter((x, i) => Math.abs(x - per[i]) <= 2).length / n).toFixed(1),
        simPerS: +(col('steps').reduce((a, b) => a + b, 0) * r.fixedDt / (dur || 1)).toFixed(3) }; // simulated s per wall s
    })(),
    intervals: iv.map((x) => Math.round(x * 10) / 10), tileCommits: col('tileCommits').reduce((a, b) => a + b, 0), programsAdded: rows[n][C.programs] - rows[0][C.programs], worst,
  };
}

// --trace: a Chrome trace of the route (main-thread tasks, GC, V8's CPU samples), kept in memory and read here: for
// each of the ten worst frames, the functions the samples fell in (self time; minified names with the code around
// them) and the GC and long tasks it overlaps; and heap allocation sampling from before the load: what the load and
// what the route allocated, by function
async function traceStart(cdp) {
  const ev = [];
  cdp.on('Tracing.dataCollected', ({ value }) => {
    for (const e of value) {
      if (e.name === 'ProfileChunk' || e.name === 'Profile' || e.name === 'route' || /GC|Scavenge|MarkCompact/.test(e.name) || (e.ph === 'X' && e.dur >= 3000)) {
        ev.push({ name: e.name, ph: e.ph, ts: e.ts, dur: e.dur, pid: e.pid, tid: e.tid, id: e.id, args: e.name === 'ProfileChunk' || e.name === 'Profile' ? e.args : undefined });
      }
    }
  });
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible',
    includedCategories: ['devtools.timeline', 'v8', 'blink.user_timing', 'disabled-by-default-v8.cpu_profiler'] } });
  return ev;
}
async function traceEnd(cdp, ev, worst, rows, loadHeap) {
  const { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
  await new Promise((r) => { cdp.once('Tracing.tracingComplete', r); cdp.send('Tracing.end'); });
  const mark = ev.find((e) => e.name === 'route');
  if (!mark) return { error: 'no route mark in the trace' };
  const tid = mark.tid; // the page's main thread
  // the main thread's CPU profile: sample times and their frames
  const prof = ev.find((e) => e.name === 'Profile' && e.pid === mark.pid && e.tid === tid);
  const nodes = new Map(), samples = [];
  let ts = prof ? prof.args.data.startTime : 0;
  for (const e of ev) {
    if (e.name !== 'ProfileChunk' || !prof || e.id !== prof.id) continue;
    const d = e.args.data, cp = d.cpuProfile || {};
    for (const nd of cp.nodes || []) nodes.set(nd.id, nd.callFrame);
    (cp.samples || []).forEach((s, i) => { ts += (d.timeDeltas || [])[i] || 0; samples.push([ts, s]); });
  }
  const srcCache = new Map();
  const where = (cf) => {
    if (!cf) return '?';
    const file = cf.url ? cf.url.replace(/^https?:\/\/[^/]+\//, '') : '';
    let code = '';
    if (file && cf.lineNumber >= 0) {
      if (!srcCache.has(file)) { const p = path.join(dist, file); srcCache.set(file, fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n') : []); }
      const line = srcCache.get(file)[cf.lineNumber] || '';
      code = line.slice(Math.max(0, cf.columnNumber - 10), cf.columnNumber + 50).replace(/\s+/g, ' ');
    }
    return `${cf.functionName || '(anonymous)'}${file ? ` ${path.basename(file)}:${cf.columnNumber}` : ''}${code ? ` «${code}»` : ''}`;
  };
  // what the load and the route allocated (garbage included; sampled from before the page loaded), by the function
  const sum = (h) => { const m = new Map(), walk = (nd) => { const k = where(nd.callFrame); m.set(k, (m.get(k) || 0) + nd.selfSize); for (const c of nd.children || []) walk(c); }; walk(h.head); return m; };
  const load = sum(loadHeap), all = sum(heap), top = (m) => [...m].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, b]) => `${(b / 1048576).toFixed(1)} MB ${k}`);
  const allocMB = { load: top(load), route: top(new Map([...all].map(([k, b]) => [k, b - (load.get(k) || 0)]))) };
  const frames = worst.map((w) => {
    const a = mark.ts + rows[w.k][0] * 1000, b = mark.ts + rows[w.k + 1][0] * 1000, self = new Map();
    for (let i = 0; i < samples.length - 1; i++) {
      const [t, id] = samples[i]; if (t < a || t >= b) continue;
      const k = where(nodes.get(id)); self.set(k, (self.get(k) || 0) + (samples[i + 1][0] - t) / 1000);
    }
    const over = (e) => e.ts < b && e.ts + (e.dur || 0) > a;
    return { at: w.at, ms: w.ms,
      samples: [...self].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, ms]) => `${ms.toFixed(1)} ms ${k}`),
      gc: ev.filter((e) => e.ph === 'X' && /GC|Scavenge|MarkCompact/.test(e.name) && e.pid === mark.pid && over(e)).map((e) => `${e.name} ${(e.dur / 1000).toFixed(1)} ms${e.tid === tid ? '' : ' (other thread)'}`),
      longTasks: ev.filter((e) => e.ph === 'X' && e.dur >= 3000 && !/GC|Scavenge|MarkCompact/.test(e.name) && over(e) && e.pid === mark.pid && e.tid === tid).map((e) => `${e.name} ${(e.dur / 1000).toFixed(1)} ms`).slice(0, 4),
      otherProcess: ev.filter((e) => e.ph === 'X' && e.dur >= 8000 && e.pid !== mark.pid && over(e)).map((e) => `${e.name} ${(e.dur / 1000).toFixed(1)} ms (pid ${e.pid})`).slice(0, 3) };
  });
  return { allocMB, frames };
}

// ---------------------------------------------------------------------------------------------------------- run
const ROUTE = args.route ? (args.route === true ? 60 : +args.route) : 0;
const TIER = (ROUTE && args.quality) || 'desktop'; // --route --quality=mobile: the phone tier's route
const VSYNC = ROUTE && !args.novsync; // --route --novsync: frames as long as their work (GPU cost against pixels)
// the route runs with vsync on (the frames a 60 Hz screen shows: a frame over 25 ms is a missed refresh); the check with
// it off (a frame takes as long as its work)
const browser = await launchChrome({ headless: true, args: VSYNC ? headlessArgs : [...headlessArgs, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
onSignals(async () => { await browser.close().catch(() => {}); server.close(); });
const rows = [], problems = [], out = [];
const q = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
try {
  for (const id of pages) {
    const b = cfg.pages[id], t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.addInitScript(countSyncCalls);
    const cdp = ROUTE && args.trace ? await ctx.newCDPSession(page) : null;
    if (cdp) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const session = await loadSample(page, `${base}/${id}/?autostart=1&quality=${TIER}${ROUTE && args.fps !== undefined ? `&fps=${args.fps}` : ''}`, errors);
    if (session.status !== 'ready') { problems.push(`${id}: not ready (${session.note})`); rows.push({ page: id, result: 'FAIL', note: session.note }); await ctx.close(); continue; }
    if (ROUTE) {
      const info = await page.evaluate(routeSetup, { sec: ROUTE, scale: args.scale ? +args.scale : 0 });
      await page.waitForTimeout(3000); // the tiles round the route's start
      const shot = async (what) => { if (args.shots) { fs.mkdirSync(args.shots, { recursive: true }); await page.screenshot({ path: path.join(args.shots, `${id}-${W}x${H}-${args.scale ? `s${args.scale}` : 'auto'}-${what}.png`) }); } };
      await shot('stand'); // --shots=<dir>: the view standing at the start and 20 s into the drive
      const loadHeap = cdp ? (await cdp.send('HeapProfiler.getSamplingProfile')).profile : null, ev = cdp ? await traceStart(cdp) : null;
      await page.evaluate(() => window.__route.go());
      if (args.shots) { await page.waitForTimeout(20000); await shot('drive'); await page.waitForTimeout(ROUTE * 1000 - 20000); } else await page.waitForTimeout(ROUTE * 1000);
      const r = await page.evaluate(() => window.__route.stop());
      const sum = { ...routeSummary(id, r), start: info.start, lateCompiles: r.late, errors: errors.slice(0, 3) };
      if (cdp) sum.trace = await traceEnd(cdp, ev, sum.worst, r.rows, loadHeap);
      await ctx.close();
      out.push(sum);
      const m = sum.meanMs;
      const F = sum.frameRate;
      rows.push({ page: id, frames: sum.frames, fps: F.mode, 'late %': F.latePct, 'even %': F.evenPct, 'sim/s': F.simPerS, 'missed %': sum.missedPct, scale: `${sum.adaptive.start}>${sum.adaptive.end} (${sum.adaptive.steps.length})`, median: sum.medianMs, p95: sum.p95Ms, p99: sum.p99Ms, longest: sum.longestMs, '>25': sum.over25, '>33': sum.over33, '>50': sum.over50, '>25/min': sum.over25PerMin, 'missed30 %': sum.missed30Pct,
        tick: m.tick.toFixed(1), 'tick p99': sum.tickMs.p99, sim: m.sim.toFixed(1), render: m.render.toFixed(1), outside: sum.outsideMeanMs, gpu: sum.gpuMs ? sum.gpuMs.mean : '-', calls: sum.calls.mean,
        'heap MB': `${sum.heapMB.start.toFixed(0)}>${sum.heapMB.end.toFixed(0)}`, gc: sum.gc.count, m: sum.drivenM, turns: sum.turns, resets: sum.resets, compiles: r.late.compileShader });
      if (errors.length) problems.push(`${id}: ${errors.length} page error(s): ${errors[0]}`);
      continue;
    }
    await page.evaluate(playStart);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(cfg.warm);
    const r = await withTimeout(page.evaluate(playWindow, cfg.window), cfg.window + 30000, `${id} window`);
    await page.keyboard.up('KeyW');
    await ctx.close();
    const d = r.t.slice(1).map((x, i) => x - r.t[i]), s = [...d].sort((x, y) => x - y);
    const med = q(s, 0.5), p95 = q(s, 0.95), mean = d.reduce((x, y) => x + y, 0) / d.length, n = d.length;
    const other = Object.values(r.other).reduce((x, y) => x + y, 0) / n;
    const longest = Math.max(...r.play), hitches = r.play.filter((x) => x > b.longest).length;
    const at = r.play.slice(0, r.play.indexOf(longest)).reduce((x, y) => x + y, 0) / 1000; // s after ready
    const bad = [];
    if (errors.length) bad.push(`${errors.length} page error(s): ${errors[0]}`);
    if (r.buffer !== cfg.size) bad.push(`drawing buffer ${r.buffer}, not ${cfg.size}`);
    if (!r.shadow) bad.push('engine.pixelStore is not installed');
    if (r.unpack > 0) bad.push(`${r.unpack} getParameter round trips for the unpack pixel-store state (${(r.unpack / n).toFixed(1)} per frame): the stall is back`);
    if (r.late.compileShader || r.late.linkProgram) {
      bad.push(`${r.late.compileShader} shader compile(s) and ${r.late.linkProgram} program link(s) in play, a stutter (draw it in engine.warmUp()); new programs: ${r.late.programs.map((p) => `'${p}'`).join(', ') || 'none from three.js'}`);
    }
    if (med > b.median) bad.push(`median ${med.toFixed(1)} ms over its budget of ${b.median}`);
    if (hitches) bad.push(`${hitches} frame(s) over ${b.longest} ms in play, the longest ${longest.toFixed(0)} ms at ${at.toFixed(1)} s after ready`);
    for (const x of bad) problems.push(`${id}: ${x}`);
    rows.push({ page: id, frames: n, median: med.toFixed(1), p95: p95.toFixed(1), budget: `${b.median} / ${b.longest}`, fps: (1000 / mean).toFixed(0),
      longest: `${longest.toFixed(0)} at ${at.toFixed(1)} s`, hitches, 'top m/s': r.top.toFixed(0),
      'unpack reads': r.unpack, compiles: r.late.compileShader, 'other reads / frame': other.toFixed(1), s: ((Date.now() - t0) / 1000).toFixed(0), result: bad.length ? 'FAIL' : 'pass' });
    out.push({ page: id, frames: n, medianMs: +med.toFixed(2), p95Ms: +p95.toFixed(2), meanMs: +mean.toFixed(2), budget: b, unpackReads: r.unpack, lateCompiles: r.late,
      longestMs: +longest.toFixed(1), longestAt: +at.toFixed(2), hitches, topSpeed: +r.top.toFixed(1),
      otherReadsPerFrame: Object.fromEntries(Object.entries(r.other).map(([k, v]) => [k, +(v / n).toFixed(2)])), buffer: r.buffer });
  }
} catch (e) {
  problems.push(`error: ${e && e.message ? e.message.split('\n')[0] : e}`);
} finally {
  await browser.close().catch(() => {});
  server.close();
}
if (args.json) console.log(JSON.stringify(out, null, 2));
if (args.out) fs.writeFileSync(args.out, JSON.stringify(out, null, 1));
if (ROUTE) {
  console.log(`\nroute, ${W}x${H} at DPR 1, ${TIER} tier, vsync ${VSYNC ? 'on' : 'off'}${args.scale ? `, render scale held at ${args.scale}` : ''}, ${ROUTE} s driven by the autopilot (ms per frame; mean ms of the tick, fixed steps, render, outside the tick and GPU)\n`);
  console.log(formatTable(rows));
  if (problems.length) { console.log(`\n${problems.join('\n')}`); process.exitCode = 1; }
  process.exit();
}
console.log(`\nplayed frame, ${cfg.size} at DPR 1, vsync off, ${cfg.window / 1000} s after ${cfg.warm / 1000} s of play (budget: median / longest frame, ms)\n`);
console.log(formatTable(rows));
for (const o of out) if (Object.keys(o.otherReadsPerFrame).length) console.log(`${o.page}: other reads per frame ${JSON.stringify(o.otherReadsPerFrame)}`);
if (problems.length) { console.log(`\nFAIL\n${problems.map((p) => `  ${p}`).join('\n')}`); process.exitCode = 1; } else console.log('\nplayed frame: pass');
