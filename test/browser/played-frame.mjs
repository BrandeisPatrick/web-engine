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
// the mean split, the split of the worst 1 %, the ten worst frames with what ran in them, and the cached near shadow
// map's rebuilds over the drive by reason and per minute (Atmosphere shadows.cache; shadowRebuilds). --trace adds a Chrome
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
//     [--novsync] [--shots=dir] [--fps=30|0] [--probe] [--out=file.json]
// --probe (a route's or the highway's; alone it drives --route): what each frame sends the GPU, as x. columns: KB
// uploaded to buffers and textures, textures and buffers made, the batches' calls, draw lists made (a pass a
// CulledBatchedMesh or TileBatch had no list for) and sub-draws, the shadow passes' triangles and calls, the cached
// shadow map's rebuilds, the first draws of a program into a render target (ANGLE over Metal builds a pipeline state
// for each pair, lazily) and the camera's x, z. Printed per page (leg): each one's mean and most per frame; the worst
// frames carry theirs, and --out every frame's and each list and pair made, with its time. With --trace the GPU
// process is traced too (its tasks over 3 ms in each worst frame). The hooks cost time: compare probe runs with probe runs.
//
// --highway[=m/s] (a route mode, judged: the highway drive): the page's freeway at highway speed, both ways. The route
// is the map's longest freeway carriageway (oneway motorway ways joined end to start, the straightest on) and the
// longest one running the other way, each from past the last closure or work-zone drum at its start to short of the
// first one ahead (world.edges), at most 7 km: of a longer one the stretch nearest the map's centre (Atlanta: the
// Connector); the autopilot drives each leg at up to 30 m/s (or the speed given), changing to the
// lane beside with the most room past slower traffic. The two legs are timed apart (the car is put at the second
// leg's start and the tiles round it built first) and the same numbers are reported per leg, and also: what streamed
// in and how far ahead (building tiles from nothing, their near level, and the near level that came after the LOD had
// already passed its switch: late), how far up the road the farthest building (a tile, or a far box: MapWorld
// streaming.far) and the farthest car (the fleet's, or a far car: traffic.far) in view are (sampled every 0.25 s),
// where the props and street kit and the freeway kit came into view (each piece shown since the last sample that
// stands in the view: the nearest tenth and the median distance; a near pop shows as a low tenth), the most triangles
// and draw calls of any frame and the heap after a forced GC at the end of each leg. The phone tier (--quality=mobile)
// runs as played: 1280x720 (the phone bench's size), vsync on, the 30 cap; it fails (exit 1) on a frame over 50 ms,
// over 1 % of the cap's ticks missed, a frame drawing more than the phone's triangle budget or a heap past its budget
// (bench/budgets.json, the page's mobile view). The desktop tier runs at
// 1920x1080 with vsync and the cap off, so a frame takes as long as its work: it fails on a median over the played
// frame's budget (20 ms, bench/budgets.json `played`), a frame over 50 ms or a heap past the desktop view's budget.
// --size and --fps override the defaults. --shots=<dir> saves a JPEG at a quarter, half and three quarters of each leg
// (the frames around a picture are left out of the numbers), the same places every run: pictures before and after.
// --dist=<dir> serves another build as it is (a copy of dist/ made before a change), never rebuilt: the before run.
// --query=<k=v&...> adds to the page's URL (an A/B on one build: --query=nofar=1, the city without its far city).
//   node test/browser/played-frame.mjs --highway [page ...] [--quality=mobile] [--size=WxH] [--shots=dir] [--dist=dir]
//     [--query=k=v] [--probe] [--legs=1] [--out=f.json]  (--legs=1: one way only, for an A/B; not the judged run)
import fs from 'node:fs';
import path from 'node:path';
import { freewayForDrive } from './freeway.mjs';
import { repoRoot, headlessArgs, parseArgs, launchChrome, watchErrors, loadSample, withTimeout, onSignals, formatTable, pageTotals, serveStatic, builtDist } from './playwright.config.mjs';

const args = parseArgs();
const BUDGETS = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench', 'budgets.json'), 'utf8')), cfg = BUDGETS.played;
const HWY = args.highway ? (args.highway === true ? 30 : +args.highway) : 0; // --highway[=m/s]: the freeway drive
if (HWY || args.probe) args.route = args.route || true; // (--probe: a route mode's option)
const pages = args._.length ? args._ : HWY ? ['atlanta-drive'] : Object.keys(cfg.pages);
for (const p of pages) if (!cfg.pages[p]) { console.error(`[played-frame] unknown page '${p}' (bench/budgets.json played: ${Object.keys(cfg.pages).join(', ')})`); process.exit(1); }
const PHONE = args.quality === 'mobile';
const [W, H] = ((args.route && args.size) || (HWY && PHONE ? '1280x720' : cfg.size)).split('x').map(Number); // --route --size=WxH: another screen
// the production build (dist/, built first when it is missing or older than the sources), or --dist as it is
const dist = await builtDist(args.dist && String(args.dist)).catch((e) => { console.error(`[played-frame] --dist: ${e.message}`); process.exit(1); });

// ------------------------------------------------------------------------------------------------ static server
const server = await serveStatic(dist), base = server.base;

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
// highway ({ speed }): the legs are the freeway's (header, --highway) and the autopilot keeps a lane, changing to the
// one beside with the most room past a slower car. Each leg is a record of its own: leg(k) puts the car at its start,
// go() starts the record, stop() returns it.
function routeSetup({ sec, scale, highway, probe }) {
  const SM = window.__sample, E = SM.engine, G = SM.game, W = G.world, P = E.profiler, B = W.bounds;
  const K = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  // a leg: the dense line every 2 m (X, Z, S: m along it) and, on the highway, the lanes there (NL lanes of LW m)
  const dense = (pieces) => { // pieces: [[ax, az, bx, bz, right offset, lanes, lane width, first lane offsets at a and b]]
    const X = [], Z = [], S = [], NL = [], LW = [], LO = [];
    for (const [ax, az, bx, bz, off, nl, lw, oa = 0, ob = oa] of pieces) {
      const [ux, uz, l] = unit([ax, az], [bx, bz]);
      for (let s = 0; s < l; s += 2) {
        X.push(ax + ux * s - uz * off); Z.push(az + uz * s + ux * off); NL.push(nl); LW.push(lw);
        LO.push(oa + (ob - oa) * s / l);
        S.push(S.length ? S.at(-1) + Math.hypot(X.at(-1) - X.at(-2), Z.at(-1) - Z.at(-2)) : 0);
      }
    }
    return { X, Z, S, NL, LW, LO };
  };
  const legs = [];
  let turns = 0;
  if (!highway) {
    const OK = /^(primary|secondary|tertiary|residential|trunk|unclassified|living_street)$/;
    const R = W.data.roads.filter((r) => r && r.p && r.p.length > 1 && OK.test(r.c));
    const at = new Map();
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
    const dir = ([ri, i, d]) => unit(R[ri].p[i], R[ri].p[i + d]);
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
    let dist = 0, since = 0, side = 1;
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
    legs.push(dense(pts.slice(1).map(([bx, bz, , , off], k) => [pts[k][0], pts[k][1], bx, bz, off, 1, 0])));
  } else {
    // the freeway: oneway motorway (else trunk) ways joined end to start, the straightest on (a ramp only where the main
    // line ends). Start a chain where no other main carriageway leads in.
    // A ramp can feed the first section at either edge of a connected map.
    const { cls, segments: FW } = highway, LEG = 7000; // m: a leg at most (Atlanta's joined freeways run on for 80 km)
    const from = new Map();
    FW.forEach((r, i) => { const k = K(...r.p[0]); if (!from.has(k)) from.set(k, []); from.get(k).push(i); });
    const near = (p) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of from.get(K(p[0] + a, p[1] + b)) || []) if (Math.hypot(FW[j].p[0][0] - p[0], FW[j].p[0][1] - p[1]) < 1.5) o.push(j); return o; };
    const lead = new Set();
    for (const r of FW) if (r.c === cls) for (const j of near(r.p.at(-1))) lead.add(j);
    const obs = W.edges ? [...W.edges.closures, ...W.edges.spots] : []; // closures and work-zone drums (world frame)
    const cand = [];
    FW.forEach((r0, i0) => {
      if (r0.c !== cls || lead.has(i0)) return;
      const seq = [r0], seen = new Set([i0]);
      for (let cur = r0; ;) {
        const u = unit(cur.p.at(-2), cur.p.at(-1));
        const nx = near(cur.p.at(-1)).filter((j) => !seen.has(j)).map((j) => { const v = unit(FW[j].p[0], FW[j].p[1]); return { j, d: u[0] * v[0] + u[1] * v[1] }; })
          .filter((o) => o.d > 0.5).sort((x, y) => (FW[y.j].c === cls) - (FW[x.j].c === cls) || y.d - x.d);
        if (!nx.length) break;
        seen.add(nx[0].j); cur = FW[nx[0].j]; seq.push(cur);
      }
      const L = dense(seq.flatMap(r => r.pieces)), n = L.X.length;
      if (n < 50) return;
      // the stretch clear of closures and drums: the longest run between two of them on this carriageway
      const cut = [0, L.S[n - 1]];
      for (const o of obs) {
        let bj = -1, bd = Infinity;
        for (let j = 0; j < n; j += 2) { const d = (L.X[j] - o.x) ** 2 + (L.Z[j] - o.z) ** 2; if (d < bd) { bd = d; bj = j; } }
        if (Math.sqrt(bd) < L.NL[bj] * L.LW[bj] / 2 + 2) cut.push(L.S[bj]);
      }
      cut.sort((a, b) => a - b);
      let a = 0, b = 0;
      for (let k = 1; k < cut.length; k++) if (cut[k] - cut[k - 1] > b - a) { a = cut[k - 1]; b = cut[k]; }
      let s0 = a > 0 ? a + 40 : a, s1 = b < L.S[n - 1] ? b - 60 : b, mid = 0, off = Infinity;
      // of a carriageway longer than a leg, the stretch round its point nearest the map's centre (the bake's origin)
      for (let j = 0; j < n; j++) { const d = Math.hypot(L.X[j] + W.offset.x, L.Z[j] + W.offset.z); if (L.S[j] >= s0 && L.S[j] <= s1 && d < off) { off = d; mid = L.S[j]; } }
      if (s1 - s0 > LEG) { s0 = Math.max(s0, Math.min(mid - LEG / 2, s1 - LEG)); s1 = s0 + LEG; }
      const keep = (j) => L.S[j] >= s0 && L.S[j] <= s1;
      const T = { X: [], Z: [], S: [], NL: [], LW: [], LO: [], name: seq[0].n || cls, off };
      for (let j = 0; j < n; j++) if (keep(j)) { T.X.push(L.X[j]); T.Z.push(L.Z[j]); T.S.push(L.S[j] - s0); T.NL.push(L.NL[j]); T.LW.push(L.LW[j]); T.LO.push(L.LO[j]); }
      if (T.X.length > 50) cand.push(T);
    });
    const full = (T) => Math.min(T.S.at(-1), LEG - 100);
    cand.sort((x, y) => full(y) - full(x) || x.off - y.off); // the longest; of those as long as a leg, the nearest the centre
    const way = (T) => unit([T.X[0], T.Z[0]], [T.X.at(-1), T.Z.at(-1)]);
    if (cand.length) {
      legs.push(cand[0]);
      const u = way(cand[0]), back = cand.find((T) => { const v = way(T); return u[0] * v[0] + u[1] * v[1] < -0.3; });
      if (back) legs.push(back);
    }
  }
  if (!legs.length) throw new Error('no route: no freeway carriageway on this map');
  let X, Z, S, NL, LW, LO, legN = 0, signalAtEnd = false;
  const useLeg = (k) => {
    legN = k;
    ({ X, Z, S, NL, LW, LO } = legs[k]);
    signalAtEnd = highway && W.props?.signals?.some(s => Math.hypot(s.x - X.at(-1), s.z - Z.at(-1)) < 24);
  };
  useLeg(0);
  const nrm = (j) => { const a = Math.min(j, X.length - 2), l = Math.hypot(X[a + 1] - X[a], Z[a + 1] - Z[a]) || 1; return [-(Z[a + 1] - Z[a]) / l, (X[a + 1] - X[a]) / l]; };
  const offAt = (j, ln) => (highway ? LO[j] + Math.min(ln, NL[j] - 1) * LW[j] : 0); // lane ln's centre (m to the right)
  const place = (k, ln = 0) => {
    const j = Math.min(X.length - 2, k), [rx, rz] = nrm(j), o = offAt(j, ln);
    G.placeCar(X[j] + rx * o, Z[j] + rz * o, Math.atan2(-(X[j + 1] - X[j]), -(Z[j + 1] - Z[j]))); G.rig.snap();
  };

  // the autopilot, after the keys are read (VehicleInput.update)
  const VMAX = highway ? highway.speed : 24;
  const st = { go: false, si: 0, stuck: 0, resets: 0, T: 0, top: 0, track: [], resetAt: [], lane: 0, laneT: 0, laneChanges: 0, done: false, hold: 0 }; // track: [s, x, z, m/s, route m] every 0.5 s
  const inp = G.input, iu = inp.update, hits = [], T = W.traffic;
  // the first vehicle on lane ln's line from `back` m behind to `reach` m ahead of route point si: m ahead (Infinity: none)
  const blocked = (ln, si, reach, back = -4) => {
    if (!T) return Infinity;
    for (let j = Math.max(0, si + Math.round(back / 2)); j < X.length && S[j] - S[si] < reach; j += 2) {
      const [rx, rz] = nrm(j), o = offAt(j, ln), x = X[j] + rx * o, z = Z[j] + rz * o;
      hits.length = 0; T.queryColliders(x, z, 1.5, hits);
      for (const h of hits) {
        if (x <= h.minX - 1 || x >= h.maxX + 1 || z <= h.minZ - 1 || z >= h.maxZ + 1) continue;
        // A car crossing on an overpass cannot block a lane in the cutting.
        const y = W.getGroundHeight(x, z, G.player.vc.position.y);
        if (h.minY < y + 2.5 && h.maxY > y) return S[j] - S[si];
      }
    }
    return Infinity;
  };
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
    if (highway) st.lane = Math.min(st.lane, NL[si] - 1);
    let k = si; while (k < X.length - 1 && S[k] - S[si] < 6 + 0.45 * v) k++;
    const [rx, rz] = nrm(k), o = offAt(k, st.lane), tx = X[k] + rx * o - px, tz = Z[k] + rz * o - pz;
    this.steer = Math.max(-1, Math.min(1, 2.5 * Math.atan2(fx * tz - fz * tx, fx * tx + fz * tz)));
    // the slowest corner within 70 m (5 m/s² across, 5 m/s² braking) and the leg's end
    let allow = Math.min(VMAX, Math.sqrt(Math.max(0, 10 * (S.at(-1) - S[si] - 4))));
    for (let j = si; j < X.length - 6 && S[j] - S[si] < 70; j += 2) {
      let d = Math.abs(Math.atan2(Z[j + 6] - Z[j + 5], X[j + 6] - X[j + 5]) - Math.atan2(Z[j + 1] - Z[j], X[j + 1] - X[j]));
      if (d > Math.PI) d = 2 * Math.PI - d;
      allow = Math.min(allow, Math.sqrt((d > 0.05 ? 50 / d : VMAX * VMAX) + 10 * (S[j] - S[si])));
    }
    // a vehicle on the line ahead: on the highway the lane beside with more room, else stop 6 m short of it
    const reach = 8 + 1.2 * v;
    let ahead = blocked(st.lane, si, reach, 4);
    if (highway && ahead < Infinity && st.T - st.laneT > 1.5) {
      let best = st.lane, room = ahead;
      for (const ln of [st.lane - 1, st.lane + 1]) if (ln >= 0 && ln < NL[si]) { const r = blocked(ln, si, reach + 30); if (r > room + 10) { room = r; best = ln; } }
      if (best !== st.lane) { st.lane = best; st.laneT = st.T; st.laneChanges++; ahead = blocked(best, si, reach, 4); }
    }
    if (ahead < Infinity) allow = Math.min(allow, Math.sqrt(Math.max(0, 10 * (ahead - 6))));
    this.throttle = v < allow - 1 ? 1 : v < allow ? 0.4 : 0;
    this.brake = v > allow + 1 ? Math.min(1, (v - allow) / 4) : 0;
    const remaining = S.at(-1) - S[si];
    if (remaining < 15) st.done = true;
    // The last ramp can end at a city signal. Wait behind an actual
    // queue for up to one signal cycle. All waiting frames are measured.
    // Holding the foot brake at rest puts the player vehicle in reverse.
    const queue = signalAtEnd && remaining < 100 && ahead < 10 && v < 3;
    st.queue = queue ? st.queue + (dt || 0) : 0;
    if (queue) st.waited += dt || 0;
    if (highway && allow === 0 && c.forwardSpeed < 1.2) {
      this.brake = 0;
      this.handbrake = true;
    }
    st.stuck = v < 3 && st.T > 3 && !st.done && !(queue && st.queue <= 40) ? st.stuck + (dt || 0) : 0;
    // Measure departure from the driver's lane. A legal outside lane can
    // be more than 15 m from the centre of a wide divided motorway.
    if (highway) {
      const [nx, nz] = nrm(si), off = offAt(si, st.lane);
      b2 = (X[si] + nx * off - px) ** 2 + (Z[si] + nz * off - pz) ** 2;
    }
    if (st.stuck > 2.5 || b2 > (highway ? 225 : 144)) { st.resetAt.push([+st.T.toFixed(1), st.stuck > 2.5 ? 'stuck' : 'off']); place(si + 30, st.lane); st.resets++; st.stuck = 0; }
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
  const cols = ['t', 'tick', 'sim', ...sys.map((s) => `sys.${s}`), 'render', 'render.occlusion', ...parts, 'calls', 'tris', 'heapMB', 'gpu', 'speed', 'steps', 'streamMB', 'tileCommits', 'programs', 'renderScale', 'pixelRatio', 'fps', 'held',
    ...(probe ? ['x.upKB', 'x.newTex', 'x.newBuf', 'x.lists', 'x.bCalls', 'x.subDraws', 'x.shTris', 'x.shCalls', 'x.rebuilds', 'x.newPairs', 'x.cx', 'x.cz'] : [])];
  if (scale) { E.adaptive = false; E.setRenderScale(scale); } // --scale: held, adaptive resolution off
  // One preallocated buffer per run. Connected freeway legs can take over
  // eight minutes at cruise speed, before the driver encounters traffic.
  const seconds = highway ? Math.max(sec, ...legs.map(L => L.S.at(-1) / VMAX)) : sec;
  const NC = cols.length, cap = Math.ceil(seconds * (highway ? 200 : 400)), buf = new Float32Array(cap * NC), occ = W.occlusion, Sx = W.streamer, Ss = Sx && Sx.stats;
  let n = 0, t0m = 0, gn = 0, commits = 0;

  // what streams in and how far ahead: each tile commit (s, layer 0 district / 1 filler / 2 near level / 3 road, from, distance
  // to the tile, its centre's distance along the car's heading, a near level's distance to its LOD point)
  const LAYER = { district: 0, filler: 1, detail: 2, roads: 3 }, lodDist = W._bopts ? W._bopts.lodDist : 0, events = [];
  if (Sx) {
    const oc = Sx.onCommit;
    Sx.onCommit = function (t, level, view, from) {
      if (oc) oc.call(this, t, level, view, from);
      if (!st.go || !view || events.length > 20000) return;
      const c = G.player.vc, fx = -Math.sin(c.heading), fz = -Math.cos(c.heading);
      const cx = t.cx ?? (t.minX + t.maxX) / 2, cz = t.cz ?? (t.minZ + t.maxZ) / 2;
      events.push([+((performance.now() - t0m) / 1000).toFixed(2), LAYER[t.layer.name] ?? 3, from, level, Math.round(Sx.constructor.rectDist(t, view.x, view.z)),
        Math.round((cx - view.x) * fx + (cz - view.z) * fz), t.cx !== undefined ? Math.round(Math.hypot(view.x - t.cx, view.y - 40, view.z - t.cz)) : -1]);
    };
  }
  // every 0.25 s, in the view: the farthest built building tile (or far box, world.farBuildings) and the farthest moving
  // car (the presenter's poses), and the cars by distance (0-150, 150-300, 300-600, 600 m and on); the far cars
  // (`traffic.far`) are counted too
  const seen = [];
  let nextSeen = 0;
  // the props and street kit (Props' furniture) and the freeway kit (Roadside): every piece shown since the last sample
  // that stands in the view, and how far away it appeared (the pop-in distance)
  const PF = W.props && W.props.furniture, RD = W.roadside && W.roadside.state ? W.roadside : null, appeared = [[], []];
  const was = [PF ? new Int8Array(PF.n) : null, RD ? new Int8Array(RD.state.length) : null];
  let prime = true;
  const pops = (k, vis, n, at, ins, cx, cz) => {
    const w = was[k], A = appeared[k], q = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const v = vis[i] >= 0 ? 1 : 0;
      if (v && !w[i] && !prime && A.length < 50000) { at(i, q); if (ins(q[0], q[1], q[2], 1)) A.push(Math.round(Math.hypot(q[0] - cx, q[2] - cz))); }
      w[i] = v;
    }
  };
  const sample = () => {
    // in view: in front, within the field of view (view space from the camera's inverse world matrix) and its far plane
    const cam = E.camera, e = cam.matrixWorldInverse.elements, tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * cam.aspect;
    const cx = cam.position.x, cz = cam.position.z;
    const ins = (x, y, z, r) => {
      const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = -(e[2] * x + e[6] * y + e[10] * z + e[14]);
      return vz > -r && vz < cam.far + r && Math.abs(vx) <= vz * th + 1.3 * r && Math.abs(vy) <= vz * tv + 1.3 * r;
    };
    let tile = 0;
    if (Sx) for (const t of Sx.tiles) {
      if (t.level < 1 || t.parent || t.layer.name === 'roads') continue; // (a road tile is no building)
      const mx = (t.minX + t.maxX) / 2, mz = (t.minZ + t.maxZ) / 2, r = Math.hypot(t.maxX - t.minX, t.maxZ - t.minZ) / 2;
      if (!ins(mx, 30, mz, r + 30)) continue;
      const d = Math.hypot(Math.max(Math.abs(t.minX - cx), Math.abs(t.maxX - cx)), Math.max(Math.abs(t.minZ - cz), Math.abs(t.maxZ - cz))); // its far corner
      if (d > tile) tile = d;
    }
    if (W.farBuildings) tile = Math.max(tile, W.farBuildings.farthest(ins, cx, cz)); // the far city's boxes (FarBuildings.js)
    let car = 0; const band = [0, 0, 0, 0], q = {};
    if (T && T.pp) for (let i = 0; i < T.act.length; i++) {
      T.pose(i, q); if (!q.active || !ins(q.x, q.y + 1, q.z, 3)) continue;
      const d = Math.hypot(q.x - cx, q.z - cz); car = Math.max(car, d); band[d < 150 ? 0 : d < 300 ? 1 : d < 600 ? 2 : 3]++;
    }
    if (T && T.far && T.far.inView) { const f = T.far.inView(ins, cx, cz); car = Math.max(car, f.farthest); for (let b = 0; b < 4; b++) band[b] += f.bands[b]; }
    if (PF) pops(0, PF.vis, PF.n, (i, q) => { q[0] = PF.cx[i]; q[1] = PF.cy[i]; q[2] = PF.cz[i]; }, ins, cx, cz);
    if (RD) pops(1, RD.state, RD.state.length, (i, q) => { q[0] = RD.pos[i * 3]; q[1] = RD.pos[i * 3 + 1]; q[2] = RD.pos[i * 3 + 2]; }, ins, cx, cz);
    prime = false;
    seen.push([+((performance.now() - t0m) / 1000).toFixed(2), Math.round(tile), Math.round(car), ...band]);
  };

  // --probe: what each frame sends the GPU (the x. columns): bytes uploaded to buffers and textures, textures and buffers
  // made, the batches' draws (CulledBatchedMesh, TileBatch: calls, draw lists made for a new pass, sub-draws), the shadow
  // passes' triangles and calls, the cached shadow map's rebuilds, the first draws of a program into a render target
  // (ANGLE over Metal makes a pipeline state for each pair, lazily) and the camera's x, z; XP.lists and XP.pairs: when
  // each list and pair came, and whose
  const XP = { up: 0, tex: 0, bufs: 0, lists: 0, bc: 0, sd: 0, sht: 0, shc: 0, np: 0, rb: 0, ev: [], pairs: [] };
  const xclear = () => { XP.up = XP.tex = XP.bufs = XP.lists = XP.bc = XP.sd = XP.sht = XP.shc = XP.np = 0; };
  const xrb = () => (W.atmo && W.atmo.shadowCache ? Object.values(W.atmo.shadowCache.rebuilds).reduce((x, y) => x + y, 0) : 0); // the shadow cache's rebuilds so far
  if (probe) {
    const gl = E.renderer.getContext(), by = (d) => (d && d.byteLength !== undefined ? d.byteLength : 0), seenP = new WeakMap(), rtId = new WeakMap();
    const w = (o, m, f) => { const g = o && o[m]; if (typeof g === 'function') o[m] = function (...a) { f(a); return g.apply(this, a); }; };
    const now = () => +((performance.now() - t0m) / 1000).toFixed(2), pname = (p) => { const q = info.programs.find((x) => x.program === p); return q ? `${q.name || '?'}#${q.id}` : '?'; };
    let prog = null, nrt = 0;
    const drew = () => {
      if (!prog) return;
      const rt = E.renderer.getRenderTarget(), key = rt || 'screen';
      let s = seenP.get(prog); if (!s) seenP.set(prog, (s = new Set()));
      if (s.has(key)) return; s.add(key);
      if (!st.go) return; // pairs first drawn before the drive (load, warm-up, the start's tiles) are not logged
      XP.np++;
      if (XP.pairs.length < 4000) { if (rt && !rtId.has(rt)) rtId.set(rt, nrt++); XP.pairs.push([now(), pname(prog), rt ? `${(rt.texture && rt.texture.name) || 'rt'}#${rtId.get(rt)} ${rt.width}x${rt.height}` : 'screen']); }
    };
    w(gl, 'useProgram', (a) => { prog = a[0]; });
    for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) w(gl, m, drew);
    const md = gl.getExtension('WEBGL_multi_draw');
    w(md, 'multiDrawElementsWEBGL', (a) => { drew(); XP.sd += a[6]; }); w(md, 'multiDrawArraysWEBGL', (a) => { drew(); XP.sd += a[5]; });
    w(md, 'multiDrawElementsInstancedWEBGL', drew); w(md, 'multiDrawArraysInstancedWEBGL', drew);
    w(gl, 'bufferData', (a) => { XP.up += typeof a[1] === 'number' ? a[1] : by(a[1]); });
    w(gl, 'bufferSubData', (a) => { XP.up += a[4] !== undefined ? a[4] * ((a[2] && a[2].BYTES_PER_ELEMENT) || 1) : by(a[2]); });
    w(gl, 'texImage2D', (a) => { XP.up += a.length >= 9 ? a[3] * a[4] * 4 : 0; });
    w(gl, 'texSubImage2D', (a) => { XP.up += a.length >= 9 ? a[4] * a[5] * 4 : 0; });
    w(gl, 'texImage3D', (a) => { XP.up += a.length >= 10 ? a[3] * a[4] * a[5] * 4 : 0; });
    w(gl, 'texSubImage3D', (a) => { XP.up += a.length >= 11 ? a[5] * a[6] * a[7] * 4 : 0; });
    w(gl, 'compressedTexImage2D', (a) => { XP.up += by(a[6]); }); w(gl, 'compressedTexSubImage2D', (a) => { XP.up += by(a[7]); });
    w(gl, 'createTexture', () => { XP.tex++; }); w(gl, 'createBuffer', () => { XP.bufs++; });
    const sm = E.renderer.shadowMap, sr = sm.render;
    sm.render = function (...a) { const t = info.render.triangles, c = info.render.calls; try { return sr.apply(this, a); } finally { XP.sht += info.render.triangles - t; XP.shc += info.render.calls - c; } };
    let bp = null; E.scene.traverse((o) => { if (!bp && o._lists) bp = o; }); // the batches' prototype (CulledBatchedMesh)
    let pt = bp && Object.getPrototypeOf(bp); while (pt && !Object.prototype.hasOwnProperty.call(pt, '_collect')) pt = Object.getPrototypeOf(pt);
    if (pt) {
      const ob = pt.onBeforeRender;
      pt.onBeforeRender = function (r, sc, cam, ...a) {
        const n0 = this._lists.size, out = ob.call(this, r, sc, cam, ...a);
        XP.bc++;
        if (this._lists.size > n0) { XP.lists++; if (XP.ev.length < 2000) XP.ev.push([now(), this.name || (this.isTileBatch ? 'tile' : '?'), cam.isPerspectiveCamera ? 'persp' : 'ortho', sc ? 'view' : 'shadow', this._multiDrawCount, this._maxInstanceCount]); }
        return out;
      };
    }
  }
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
    buf[o++] = st.hold;
    if (probe) {
      const rb = xrb();
      buf[o++] = XP.up / 1024; buf[o++] = XP.tex; buf[o++] = XP.bufs; buf[o++] = XP.lists; buf[o++] = XP.bc; buf[o++] = XP.sd; buf[o++] = XP.sht; buf[o++] = XP.shc; buf[o++] = rb - XP.rb; buf[o++] = XP.np;
      buf[o++] = E.camera.position.x; buf[o++] = E.camera.position.z;
      xclear(); XP.rb = rb;
    }
    commits = c;
    if (a - t0m >= nextSeen) { nextSeen = a - t0m + 250; sample(); }
  };
  window.__played.late = { compileShader: 0, linkProgram: 0, at: [] }; // compiles and links from here on (countSyncCalls), each link's time and caller
  const shadowCache = W.atmo && W.atmo.shadowCache && W.atmo.shadowCache.enabled ? W.atmo.shadowCache : null;
  let shadow0 = {}; // the cached shadow map's rebuilds by reason at go()
  window.__route = {
    legs: legs.length,
    leg(k) { useLeg(k); st.si = 0; st.lane = highway ? Math.max(0, NL[0] - 2) : 0; st.done = false; place(0, st.lane); return { routeM: Math.round(S.at(-1)), start: [Math.round(X[0]), Math.round(Z[0])] }; },
    go() {
      place(st.si, st.lane); t0m = performance.now(); performance.mark('route'); commits = Ss ? Ss.builds + Ss.upgrades : 0;
      n = 0; nextSeen = 0; events.length = 0; seen.length = 0; prime = true; appeared[0].length = 0; appeared[1].length = 0; Object.assign(st, { T: 0, top: 0, track: [], resetAt: [], resets: 0, laneChanges: 0, laneT: 0, stuck: 0, queue: 0, waited: 0, done: false });
      window.__played.late = { compileShader: 0, linkProgram: 0, at: [] }; progs.clear(); for (const p of info.programs) progs.add(p);
      if (shadowCache) shadow0 = { ...shadowCache.rebuilds };
      xclear(); XP.ev.length = XP.pairs.length = 0; XP.rb = xrb();
      st.go = true;
    },
    state() { return { done: st.done, driven: Math.round(S[st.si]), routeM: Math.round(S.at(-1)), T: +st.T.toFixed(1), n }; },
    hold(on) { st.hold = on ? 1 : 0; },
    stop() {
      st.go = false;
      if (n >= cap) throw new Error('route frame buffer full: refusing to report an incomplete drive');
      const rows = []; for (let i = 0; i < n; i++) rows.push(Array.from(buf.subarray(i * NC, i * NC + NC)));
      return { cols, rows, resets: st.resets, resetAt: st.resetAt, track: st.track, routeM: Math.round(S.at(-1)), driven: Math.round(S[st.si]), turns, top: st.top, gpuApprox: P.gpuApprox, tier: G.Q.tier, frameRate: E.frameRate, fixedDt: E.fixedDt,
        leg: legN, laneChanges: st.laneChanges, signalWaitS: st.waited, probe: probe ? { lists: XP.ev.slice(), pairs: XP.pairs.slice() } : undefined, events: events.slice(), seen: seen.slice(), lodDist, appeared: appeared.map((a) => a.slice()),
        shadowRebuilds: shadowCache ? Object.fromEntries(Object.entries(shadowCache.rebuilds).map(([k, v]) => [k, v - (shadow0[k] || 0)]).filter(([, v]) => v)) : null,
        late: { ...window.__played.late, programs: info.programs.filter((p) => !progs.has(p)).map((p) => p.name || p.cacheKey.slice(0, 100)), at: window.__played.late.at.map(([t, w]) => [+((t - t0m) / 1000).toFixed(2), w]) } };
    },
  };
  window.__route.leg(0);
  return { routeM: Math.round(S.at(-1)), turns, start: [Math.round(X[0]), Math.round(Z[0])], legs: legs.map((L) => ({ m: Math.round(L.S.at(-1)), from: [Math.round(L.X[0]), Math.round(L.Z[0])], to: [Math.round(L.X.at(-1)), Math.round(L.Z.at(-1))] })) };
}

// percentiles and the frame list of a route run: frame k is the interval from tick k to tick k+1 (what the player sees),
// tick k's work at its start and the rest ("outside": GC and tasks between ticks, the wait for the GPU) after it. The
// frames next to a picture (--shots: held) are left out of the numbers.
function routeSummary(id, r) {
  const C = Object.fromEntries(r.cols.map((c, i) => [c, i])), rows = r.rows, N = rows.length - 1;
  const held = (k) => C.held !== undefined && [k - 1, k, k + 1].some((j) => rows[j] && rows[j][C.held]);
  const K = [...Array(N).keys()].filter((k) => !held(k)), n = K.length; // the frames counted
  const col = (c) => K.map((k) => rows[k][C[c]]);
  const iv = rows.slice(0, N).map((x, k) => rows[k + 1][0] - x[0]), ivK = K.map((k) => iv[k]), s = [...ivK].sort((a, b) => a - b), q = (p) => s[Math.min(n - 1, Math.floor(p * n))];
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), wall = (rows[N][0] - rows[0][0]) / 1000, dur = ivK.reduce((a, b) => a + b, 0) / 1000;
  const timing = r.cols.filter((c) => c === 'tick' || c === 'sim' || c === 'render' || /^(sys|car|world|fx|render)\./.test(c));
  const XC = r.cols.filter((c) => c.startsWith('x.')), xs = (x) => Object.fromEntries(XC.map((c) => [c.slice(2), +x[C[c]].toFixed(1)])); // --probe
  const heap = rows.slice(0, N).map((x) => x[C.heapMB]), gc = [];
  for (let k = 1; k < N; k++) if (heap[k] < heap[k - 1] - 1) gc.push({ at: +(rows[k][0] / 1000).toFixed(2), freedMB: +(heap[k - 1] - heap[k]).toFixed(1), frameMs: +iv[k - 1].toFixed(1) });
  const gpu = col('gpu').filter((x) => x >= 0);
  const order = [...K].sort((a, b) => iv[b] - iv[a]);
  const worst = order.slice(0, 10).map((k) => {
    const x = rows[k], parts = timing.filter((c) => c !== 'tick').map((c) => [c, x[C[c]]]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { k, at: +(x[0] / 1000).toFixed(2), ms: +iv[k].toFixed(1), tick: +x[C.tick].toFixed(1), outside: +(iv[k] - x[C.tick]).toFixed(1), parts: Object.fromEntries(parts.map(([c, v]) => [c, +v.toFixed(1)])),
      streamMB: +x[C.streamMB].toFixed(1), tileCommits: x[C.tileCommits], gcMB: k > 0 && heap[k] < heap[k - 1] - 1 ? +(heap[k - 1] - heap[k]).toFixed(1) : 0, calls: x[C.calls], speed: +x[C.speed].toFixed(0), steps: x[C.steps], probe: XC.length ? xs(x) : undefined };
  });
  const p99set = order.slice(0, Math.max(1, Math.round(n / 100)));
  const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);
  return {
    page: id, tier: r.tier, frames: n, leftOut: N - n, track: r.track, resetAt: r.resetAt, signalWaitS: +r.signalWaitS.toFixed(2), seconds: +dur.toFixed(1), routeM: r.routeM, drivenM: r.driven, turns: r.turns, resets: r.resets, topSpeed: +r.top.toFixed(1),
    medianMs: +q(0.5).toFixed(2), p95Ms: +q(0.95).toFixed(2), p99Ms: +q(0.99).toFixed(2), longestMs: +s[n - 1].toFixed(1),
    tickMs: (() => { const t = col('tick').sort((a, b) => a - b); return { p50: +t[n >> 1].toFixed(2), p99: +t[Math.floor(n * 0.99)].toFixed(2), max: +t[n - 1].toFixed(1) }; })(),
    missedPct: +(100 * ivK.filter((x) => x > 20.8).length / n).toFixed(1), // over 1.25 x 16.7 ms: a refresh missed (vsync on)
    over25: ivK.filter((x) => x > 25).length, over33: ivK.filter((x) => x > 33).length, over25PerMin: +(ivK.filter((x) => x > 25).length / dur * 60).toFixed(1),
    over50: ivK.filter((x) => x > 50).length, missed30Pct: +(100 * ivK.filter((x) => x > 41.7).length / n).toFixed(1), // the 30 standard: a hitch; over 1.25 x 33.3 ms, a tick missed
    meanMs: Object.fromEntries(timing.map((c) => [c, +mean(col(c)).toFixed(3)])),
    worst1pctMeanMs: Object.fromEntries([['interval', +mean(p99set.map((k) => iv[k])).toFixed(2)], ...timing.map((c) => [c, +mean(p99set.map((k) => rows[k][C[c]])).toFixed(2)])]),
    outsideMeanMs: +mean(K.map((k) => iv[k] - rows[k][C.tick])).toFixed(2),
    gpuMs: gpu.length ? { mean: +mean(gpu).toFixed(2), p99: +[...gpu].sort((a, b) => a - b)[Math.floor(gpu.length * 0.99)].toFixed(2), approx: r.gpuApprox } : null,
    calls: { mean: Math.round(mean(col('calls'))), max: Math.max(...col('calls')) }, trianglesM: +(mean(col('tris')) / 1e6).toFixed(2), trianglesMaxM: +(Math.max(...col('tris')) / 1e6).toFixed(3),
    heapMB: { start: +heap[0].toFixed(1), end: +heap[N - 1].toFixed(1), max: +Math.max(...heap).toFixed(1) }, gc: { count: gc.length, freedMB: +gc.reduce((a, g) => a + g.freedMB, 0).toFixed(0), list: gc },
    adaptive: (() => { // render scale x pixel ratio per frame: where it starts and settles, each step and its frame
      const k = rows.map((x) => +(x[C.renderScale] * x[C.pixelRatio]).toFixed(3)), steps = [];
      for (let i = 1; i < N; i++) if (k[i] !== k[i - 1]) steps.push({ at: +(rows[i][0] / 1000).toFixed(1), from: k[i - 1], to: k[i], frameMs: +iv[i].toFixed(1), nextMs: +(iv[i + 1] || 0).toFixed(1) });
      const last = k.at(-1), since = steps.length ? steps.at(-1).at : 0;
      return { start: k[0], end: last, heldFromS: since, steps, meanScale: +(k.reduce((a, b) => a + b, 0) / k.length).toFixed(3) };
    })(),
    frameRate: (() => { // --fps: the cap per frame (0 uncapped: 60 Hz), late = over 1.2 x its period, even = within 2 ms of it
      const per = K.map((k) => 1000 / (rows[k][C.fps] || 60));
      return { mode: r.frameRate, latePct: +(100 * ivK.filter((x, i) => x > 1.2 * per[i]).length / n).toFixed(1),
        evenPct: +(100 * ivK.filter((x, i) => Math.abs(x - per[i]) <= 2).length / n).toFixed(1),
        simPerS: +(rows.slice(0, N).reduce((a, x) => a + x[C.steps], 0) * r.fixedDt / (wall || 1)).toFixed(3) }; // simulated s per wall s
    })(),
    // what streamed in and how far ahead (events: [s, layer 0 district / 1 filler / 2 near level, from, level, m to the
    // tile, m ahead along the heading, a near level's m to its LOD point]) and what was in view (seen: [s, farthest
    // building tile, farthest car, cars 0-150, 150-300, 300-600, 600+ m])
    streamed: r.events ? (() => {
      const E = r.events, D = E.filter((e) => e[1] === 0 && e[2] === 0), Nr = E.filter((e) => e[1] === 2);
      const late = Nr.filter((e) => e[6] >= 0 && e[6] < r.lodDist);
      return { districtTiles: D.length, districtAheadMedianM: med(D.map((e) => e[5])), districtNearestM: D.length ? Math.min(...D.map((e) => e[4])) : null,
        fillerTiles: E.filter((e) => e[1] === 1 && e[2] === 0).length, nearLevels: Nr.length, nearLevelAtLodMedianM: med(Nr.map((e) => e[6])), nearLevelLate: late.length, lodDist: r.lodDist };
    })() : undefined,
    inView: r.seen && r.seen.length ? (() => {
      const V = r.seen, c = (i) => V.map((x) => x[i]);
      return { samples: V.length, buildingsFarthestMedianM: med(c(1)), buildingsFarthestMinM: Math.min(...c(1)), carFarthestMedianM: med(c(2)), carFarthestMinM: Math.min(...c(2)),
        carsMean: [3, 4, 5, 6].map((i) => +mean(c(i)).toFixed(1)) };
    })() : undefined,
    // the props and street kit, the freeway kit: how far away a piece came into view (pieces, the nearest tenth, median m)
    appeared: r.appeared ? Object.fromEntries(['props', 'freewayKit'].map((k, i) => {
      const a = r.appeared[i].slice().sort((x, y) => x - y);
      return [k, { pieces: a.length, p10M: a.length ? a[Math.floor(a.length * 0.1)] : null, medianM: med(a) }];
    })) : undefined,
    laneChanges: r.laneChanges, leg: r.leg,
    // --probe: the x. columns per frame (mean and most) and every frame's, the draw lists made and the program-target pairs
    probe: XC.length ? { mean: Object.fromEntries(XC.map((c) => [c.slice(2), +mean(col(c)).toFixed(2)])), max: Object.fromEntries(XC.map((c) => [c.slice(2), +Math.max(...col(c)).toFixed(1)])),
      cols: XC.map((c) => c.slice(2)), frames: K.map((k) => XC.map((c) => +rows[k][C[c]].toFixed(1))), ...r.probe } : undefined,
    // the cached near shadow map (Atmosphere shadows.cache): its rebuilds over the drive by reason, and per minute
    shadowRebuilds: r.shadowRebuilds ? { ...r.shadowRebuilds, perMin: +(Object.values(r.shadowRebuilds).reduce((a, b) => a + b, 0) / dur * 60).toFixed(1) } : null,
    intervals: iv.map((x) => Math.round(x * 10) / 10), tileCommits: col('tileCommits').reduce((a, b) => a + b, 0), programsAdded: rows[N][C.programs] - rows[0][C.programs], worst,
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
    includedCategories: ['devtools.timeline', 'v8', 'blink.user_timing', 'disabled-by-default-v8.cpu_profiler', ...(args.probe ? ['gpu', 'gpu.angle', 'gpu.service', 'disabled-by-default-gpu.decoder', 'viz', 'cc'] : [])] } });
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
      // the other processes' tasks over 8 ms (--probe: over 3 ms, the 25 longest, with the GPU process's categories traced)
      otherProcess: ev.filter((e) => e.ph === 'X' && e.dur >= (args.probe ? 3000 : 8000) && e.pid !== mark.pid && over(e)).sort((x, y) => (args.probe ? y.dur - x.dur : 0))
        .map((e) => `${e.name} ${(e.dur / 1000).toFixed(1)} ms (pid ${e.pid}${args.probe ? ` tid ${e.tid}` : ''})`).slice(0, args.probe ? 25 : 3) };
  });
  return { allocMB, frames };
}

// ---------------------------------------------------------------------------------------------------------- run
const ROUTE = HWY ? 240 : args.route ? (args.route === true ? 60 : +args.route) : 0; // --highway: minimum recording capacity per leg
const TIER = (ROUTE && args.quality) || 'desktop'; // --route --quality=mobile: the phone tier's route
// --highway: the phone as played (the 30 cap, vsync), the desktop with both off (a frame as long as its work)
const FPS = args.fps !== undefined ? args.fps : HWY ? (PHONE ? 30 : 0) : undefined;
const VSYNC = ROUTE && !args.novsync && !(HWY && !PHONE && args.fps === undefined); // --route --novsync: frames as long as their work (GPU cost against pixels)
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
    const cdp = ROUTE && (args.trace || HWY) ? await ctx.newCDPSession(page) : null; // --highway: the heap after a forced GC
    if (cdp && args.trace) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const session = await loadSample(page, `${base}/${id}/?autostart=1&quality=${TIER}${ROUTE && FPS !== undefined ? `&fps=${FPS}` : ''}${args.query ? `&${args.query}` : ''}`, errors);
    if (session.status !== 'ready') { problems.push(`${id}: not ready (${session.note})`); rows.push({ page: id, result: 'FAIL', note: session.note }); await ctx.close(); continue; }
    if (ROUTE) {
      const highway = HWY ? { speed: HWY, ...await freewayForDrive(page) } : null;
      const info = await page.evaluate(routeSetup, { sec: ROUTE, scale: args.scale ? +args.scale : 0, highway, probe: !!args.probe });
      if (HWY) console.log(`[played-frame] ${id}: ${info.legs.map((L, k) => `leg ${k} ${L.m} m from ${L.from} to ${L.to}`).join('; ')}`);
      const shot = async (what) => {
        if (!args.shots) return;
        fs.mkdirSync(args.shots, { recursive: true });
        if (HWY) await page.screenshot({ path: path.join(args.shots, `${id}-${TIER}-${what}.jpg`), type: 'jpeg', quality: 88 });
        else await page.screenshot({ path: path.join(args.shots, `${id}-${W}x${H}-${args.scale ? `s${args.scale}` : 'auto'}-${what}.png`) });
      };
      const heapGc = async () => { // the heap after a forced GC and the downloads so far (as npm run perf reads them)
        if (!cdp) return null;
        for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage');
        return page.evaluate(pageTotals);
      };
      for (let k = 0; k < (HWY ? Math.min(info.legs.length, +args.legs || Infinity) : 1); k++) {
        if (k) await page.evaluate((j) => window.__route.leg(j), k);
        await page.waitForTimeout(3000); // the tiles round the route's start
        if (!HWY) await shot('stand'); // --shots=<dir>: the view standing at the start and 20 s into the drive
        const loadHeap = cdp && args.trace ? (await cdp.send('HeapProfiler.getSamplingProfile')).profile : null, ev = cdp && args.trace ? await traceStart(cdp) : null;
        await page.evaluate(() => window.__route.go());
        if (HWY) { // to the leg's end; pictures at a quarter, a half and three quarters of it (held: left out of the numbers)
          const marks = args.shots ? [0.25, 0.5, 0.75] : [], limit = Date.now() + (info.legs[k].m / (HWY * 0.4) + 60) * 1000;
          for (;;) {
            await page.waitForTimeout(100);
            const st = await page.evaluate(() => window.__route.state());
            if (marks.length && st.driven >= marks[0] * st.routeM) {
              await page.evaluate(() => window.__route.hold(true));
              await shot(`leg${k}-${Math.round(marks.shift() * 100)}`);
              await page.evaluate(() => window.__route.hold(false));
            }
            if (st.done || Date.now() > limit) break;
          }
        } else if (args.shots) { await page.waitForTimeout(20000); await shot('drive'); await page.waitForTimeout(ROUTE * 1000 - 20000); } else await page.waitForTimeout(ROUTE * 1000);
        const r = await page.evaluate(() => window.__route.stop());
        const sum = { ...routeSummary(id, r), start: info.start, lateCompiles: r.late, errors: errors.slice(0, 3) };
        if (cdp && args.trace) sum.trace = await traceEnd(cdp, ev, sum.worst, r.rows, loadHeap);
        if (HWY) sum.totals = await heapGc();
        out.push(sum);
        const m = sum.meanMs;
        const F = sum.frameRate;
        if (HWY) { // the judged numbers, per leg
          const view = BUDGETS.views[PHONE ? `${id}-mobile` : id] || {}, bad = [], T = sum.totals || {};
          if (sum.over50) bad.push(`${sum.over50} frame(s) over 50 ms, the longest ${sum.longestMs} ms`);
          if (PHONE && FPS == 30 && sum.missed30Pct > 1) bad.push(`${sum.missed30Pct} % of the 30 cap's ticks missed`);
          if (!PHONE && !VSYNC && sum.medianMs > cfg.pages[id].median) bad.push(`median ${sum.medianMs} ms over its budget of ${cfg.pages[id].median}`);
          if (PHONE && view.triangles && sum.trianglesMaxM * 1e6 > view.triangles) bad.push(`${sum.trianglesMaxM} M triangles in a frame, over ${view.triangles / 1e6} M`);
          if (view.heapMB && T.heapMB > view.heapMB) bad.push(`heap ${T.heapMB.toFixed(0)} MB after a GC, over ${view.heapMB}`);
          if (sum.drivenM < 0.9 * sum.routeM) bad.push(`drove ${sum.drivenM} of ${sum.routeM} m`);
          for (const x of bad) problems.push(`${id} leg ${k}: ${x}`);
          const SD = sum.streamed || {}, V = sum.inView || {}, AP = sum.appeared || {}, ap = (a) => (a && a.pieces ? `${a.p10M}/${a.medianM}` : '-');
          rows.push({ page: id, leg: k, m: `${sum.drivenM}/${sum.routeM}`, s: sum.seconds, 'top m/s': sum.topSpeed, lanes: sum.laneChanges, resets: sum.resets, fps: F.mode, median: sum.medianMs, p99: sum.p99Ms, longest: sum.longestMs, '>50': sum.over50, 'missed30 %': sum.missed30Pct,
            'tick p99': sum.tickMs.p99, 'calls max': sum.calls.max, 'tris max M': sum.trianglesMaxM, 'heap GC MB': T.heapMB ? T.heapMB.toFixed(0) : '-', 'dl MB': T.assetMB ? T.assetMB.toFixed(1) : '-',
            'tiles (ahead m)': `${SD.districtTiles ?? '-'} (${SD.districtAheadMedianM ?? '-'})`, 'near late': `${SD.nearLevelLate ?? '-'}/${SD.nearLevels ?? '-'}`,
            'bldg far m': V.buildingsFarthestMedianM ?? '-', 'car far m': V.carFarthestMedianM ?? '-', cars: V.carsMean ? V.carsMean.join('/') : '-', 'props m': ap(AP.props), 'fwy kit m': ap(AP.freewayKit), result: bad.length ? 'FAIL' : 'pass' });
        } else {
          rows.push({ page: id, frames: sum.frames, fps: F.mode, 'late %': F.latePct, 'even %': F.evenPct, 'sim/s': F.simPerS, 'missed %': sum.missedPct, scale: `${sum.adaptive.start}>${sum.adaptive.end} (${sum.adaptive.steps.length})`, median: sum.medianMs, p95: sum.p95Ms, p99: sum.p99Ms, longest: sum.longestMs, '>25': sum.over25, '>33': sum.over33, '>50': sum.over50, '>25/min': sum.over25PerMin, 'missed30 %': sum.missed30Pct,
            tick: m.tick.toFixed(1), 'tick p99': sum.tickMs.p99, sim: m.sim.toFixed(1), render: m.render.toFixed(1), outside: sum.outsideMeanMs, gpu: sum.gpuMs ? sum.gpuMs.mean : '-', calls: sum.calls.mean,
            'heap MB': `${sum.heapMB.start.toFixed(0)}>${sum.heapMB.end.toFixed(0)}`, gc: sum.gc.count, m: sum.drivenM, turns: sum.turns, resets: sum.resets, compiles: r.late.compileShader,
            'shadow rebuilds/min': sum.shadowRebuilds ? sum.shadowRebuilds.perMin : '-' });
        }
      }
      await ctx.close();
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
  console.log(HWY ? `\nhighway, ${W}x${H} at DPR 1, ${TIER} tier, vsync ${VSYNC ? 'on' : 'off'}, cap ${FPS || 'off'}, up to ${HWY} m/s, each way (ms per frame; tiles: building tiles streamed in, median m ahead; near late: near levels that came after their LOD switch; bldg / car far: the farthest building tile and car in view, median m; cars: in view at 0-150, 150-300, 300-600, 600+ m; props / fwy kit m: where the props and street kit / the freeway kit came into view, nearest tenth / median m)\n`
    : `\nroute, ${W}x${H} at DPR 1, ${TIER} tier, vsync ${VSYNC ? 'on' : 'off'}${args.scale ? `, render scale held at ${args.scale}` : ''}, ${ROUTE} s driven by the autopilot (ms per frame; mean ms of the tick, fixed steps, render, outside the tick and GPU)\n`);
  console.log(formatTable(rows));
  for (const o of out) if (o.probe) console.log(`${o.page}${HWY ? ` leg ${o.leg}` : ''} probe, per frame mean (most): ${o.probe.cols.filter((k) => k !== 'cx' && k !== 'cz').map((k) => `${k} ${o.probe.mean[k]} (${o.probe.max[k]})`).join(', ')}; ${o.probe.lists.length} draw lists, ${o.probe.pairs.length} program-target pairs (--out: each, and every frame's)`);
  if (problems.length) { console.log(`\n${problems.join('\n')}`); process.exitCode = 1; } else if (HWY) console.log('\nhighway: pass');
  process.exit();
}
console.log(`\nplayed frame, ${cfg.size} at DPR 1, vsync off, ${cfg.window / 1000} s after ${cfg.warm / 1000} s of play (budget: median / longest frame, ms)\n`);
console.log(formatTable(rows));
for (const o of out) if (Object.keys(o.otherReadsPerFrame).length) console.log(`${o.page}: other reads per frame ${JSON.stringify(o.otherReadsPerFrame)}`);
if (problems.length) { console.log(`\nFAIL\n${problems.map((p) => `  ${p}`).join('\n')}`); process.exitCode = 1; } else console.log('\nplayed frame: pass');
