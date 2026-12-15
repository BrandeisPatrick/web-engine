// Which systems make a frame's draws, and where does the main thread's render time go? Per bench view
// (bench/budgets.json) at its bench size and tier on the dev server, per pose: a census of the scene graph (objects,
// meshes, batches, instances), the draws per pass (scene, shadow, post) and per system (a renderBufferDirect hook:
// WebGL calls, sub-draws, a multi-draw counting each of its draws, and triangles), the ms of render(scene) and of the
// shadow passes, and a V8 CPU profile over bench frames (inclusive and self ms per frame of the hottest functions).
// A system is the first of RULES whose pattern matches the object's path of names in the scene; anything else shows
// as other:<first two names>. Measurements, no verdict: for an A/B run it at both commits (a copy of the base) or pass
// a page query (--query=noocclusion=1). The ms are a measurement: the main GPU queue under quiet.sh.
//   node tools/checks/draw-census.mjs [view ...] [--poses=a,b] [--frames=48] [--query=k=v] [--out=file.json]
import fs from 'node:fs';
import path from 'node:path';
import { openPage, outDir, parseArgs, repoRoot } from './lib.mjs';

const args = parseArgs();
const budgets = JSON.parse(fs.readFileSync(path.join(repoRoot, 'bench/budgets.json'), 'utf8'));
const views = args._.length ? args._ : Object.keys(budgets.views);
const FRAMES = +args.frames || 48;
const out = args.out ? path.resolve(String(args.out)) : path.join(outDir('draw-census'), 'census.json');
const result = { started: new Date().toISOString(), views: {} };
const save = () => fs.writeFileSync(out, JSON.stringify(result, null, 1));

// in the page: the hooks (renderBufferDirect counts per system and pass; render and shadowMap.render timed)
function install() {
  if (window.__census) return;
  const s = window.__sample, R = s.engine.renderer, scene = s.engine.scene;
  const RULES = [
    ['sky', /(^|\/)sky$/], ['landmarks', /(^|\/)landmarks(\/|$)/], ['traffic-fx', /traffic-(headlight|contact)/], ['traffic-hd', /traffic-hd/],
    ['far-traffic', /far-traffic/], ['traffic', /(^|\/)traffic(\/|-|$)/], ['parked-cars', /parked-cars/], ['far-buildings', /far-buildings/],
    ['facade-kit', /building-kit/], ['building-windows', /building-windows/], ['buildings-near', /buildings-near/], ['buildings-lod', /buildings-detail/],
    ['buildings', /(^|\/)(buildings|filler|district|context-blocks|detail)(\/|$|:)/], ['wall-kit', /wall-kit/], ['veg-impostors', /veg-impostors|vegImpostor/],
    ['trees', /(^|\/)(trees|veg-)/], ['street-kit', /street-furniture/], ['signals', /signal-lenses/], ['roadside', /roadside/],
    ['loose-props', /(^|\/)loose-/], ['props', /(^|\/)props(\/|$)/], ['rails', /(^|\/)rails(\/|$)/], ['structures', /sidewalks\+structures/],
    ['sidewalks', /sidewalks|tactile-pads/], ['roads', /(^|\/)(roads|roadPaint|road[^s])/], ['car-fx', /tyre(Marks|Smoke)/],
    ['ground', /(^|\/)(ground|ground-cut|ground-decals|parks|far-land|hill-scrub|ponds|verge|riprap|seawalls|bay|shore)/],
    ['edges', /(^|\/)(edges|edge-closures)/], ['water', /waterfront|boats|wakes|pier/],
  ];
  const sysCache = new WeakMap();
  const sysOf = (o) => {
    let k = sysCache.get(o);
    if (k !== undefined) return k;
    const parts = []; let x = o;
    for (; x && x !== scene; x = x.parent) parts.unshift(x.name || `~${x.type}`);
    const p = parts.join('/');
    k = x !== scene ? 'offscene' : (RULES.find(([, re]) => re.test(p)) || [])[0];
    if (!k) { const named = parts.filter((n) => !n.startsWith('~')); k = `other:${named.length ? named.slice(0, 2).join('/') : p}`; }
    sysCache.set(o, k);
    return k;
  };
  const C = window.__census = { stats: null, inShadow: 0, t: {}, n: {}, sysOf };
  const add = (k, v) => { C.t[k] = (C.t[k] || 0) + v; C.n[k] = (C.n[k] || 0) + 1; };
  const rbd = R.renderBufferDirect;
  R.renderBufferDirect = function (camera, sc, geometry, material, object, group) {
    if (!C.stats) return rbd.call(this, camera, sc, geometry, material, object, group);
    const ri = R.info.render, c0 = ri.calls, t0 = ri.triangles;
    rbd.call(this, camera, sc, geometry, material, object, group);
    const dc = ri.calls - c0;
    if (!dc) return;
    const key = object ? sysOf(object) : 'none', where = C.inShadow ? 'shadow' : sc === scene ? 'scene' : 'post', id = `${key}|${where}`;
    const e = C.stats[id] || (C.stats[id] = { key, where, calls: 0, sub: 0, tris: 0 });
    e.calls += dc; e.tris += ri.triangles - t0; e.sub += object && object.isBatchedMesh ? (object._multiDrawCount || 1) : dc;
  };
  const sm = R.shadowMap, smr = sm.render;
  sm.render = function (...a) { const t0 = performance.now(); C.inShadow++; try { return smr.apply(this, a); } finally { C.inShadow--; add('shadow', performance.now() - t0); } };
  const rr = R.render;
  R.render = function (sc, cam) { const t0 = performance.now(); try { return rr.call(this, sc, cam); } finally { add(sc === scene ? 'render(scene)' : 'render(other)', performance.now() - t0); } };
}

function census() {
  const s = window.__sample, C = window.__census;
  const c = { objects: 0, meshes: 0, visibleMeshes: 0, autoMatrix: 0, castShadow: 0, batched: 0, batchedInstances: 0, instanced: 0, instances: 0, bySys: {} };
  s.engine.scene.traverse((o) => {
    c.objects++; if (o.matrixAutoUpdate) c.autoMatrix++;
    if (o.isBatchedMesh) { c.batched++; c.batchedInstances += o.instanceCount; }
    if (o.isInstancedMesh) { c.instanced++; c.instances += o.count; }
    if (o.isMesh) { c.meshes++; if (o.castShadow) c.castShadow++; const k = C.sysOf(o); c.bySys[k] = (c.bySys[k] || 0) + 1; }
  });
  s.engine.scene.traverseVisible((o) => { if (o.isMesh) c.visibleMeshes++; });
  return c;
}

// s.bench(n) renders more frames than n (warm-up, sync): per frame below is per render(scene)
function frames({ n, stats }) {
  const s = window.__sample, C = window.__census;
  C.stats = stats ? {} : null; C.t = {}; C.n = {};
  const ms = s.bench(n), r = { ms, stats: C.stats, t: C.t, n: C.n };
  C.stats = null;
  return r;
}

// a V8 profile -> ms per frame: the top self-time and inclusive functions (name file:line)
function digest(profile, nFrames) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map(), self = new Map(), incl = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const keyOf = (cf) => `${cf.functionName || '(anon)'} ${cf.url.split('/').pop().split('?')[0]}:${cf.lineNumber + 1}`;
  for (let i = 0; i < profile.samples.length; i++) {
    const dt = (profile.timeDeltas[i + 1] ?? profile.timeDeltas[i]) / 1000;
    let id = profile.samples[i];
    const k0 = keyOf(byId.get(id).callFrame);
    if (k0.startsWith('(idle)') || k0.startsWith('(program)')) continue;
    self.set(k0, (self.get(k0) || 0) + dt);
    const seen = new Set();
    for (; id !== undefined; id = parent.get(id)) { const k = keyOf(byId.get(id).callFrame); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + dt); } }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / nFrames).toFixed(3)]);
  return { self: top(self, 40), incl: top(incl, 80) };
}

for (const id of views) {
  const v = budgets.views[id], [w, h] = v.size.split('x').map(Number);
  const { page, close } = await openPage(v.page, `bench=1&size=${w}x${h}&quality=${v.tier}${args.query ? `&${args.query}` : ''}`, { size: [w, h] });
  try {
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await ev(install);
    const poses = args.poses ? String(args.poses).split(',') : await ev(() => window.__sample.poses.slice());
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 50 });
    const V = result.views[id] = {};
    for (const pose of poses) {
      await ev(async (p) => { const s = window.__sample; s.pose(p); await s.settle(); }, pose);
      const c = await ev(census);
      const st = await ev(frames, { n: 24, stats: true }), ns = st.n['render(scene)'];
      await ev(frames, { n: 24, stats: false }); // warm
      const tm = await ev(frames, { n: FRAMES, stats: false }), nf = tm.n['render(scene)'];
      await cdp.send('Profiler.start');
      const pr = await ev(frames, { n: FRAMES, stats: false });
      const { profile } = await cdp.send('Profiler.stop');
      const draws = Object.values(st.stats).map((e) => ({ ...e, calls: +(e.calls / ns).toFixed(1), sub: +(e.sub / ns).toFixed(1), tris: Math.round(e.tris / ns) }));
      const ms = Object.fromEntries(Object.entries(tm.t).map(([k, x]) => [k, +(x / nf).toFixed(3)]));
      V[pose] = { census: c, benchMs: +tm.ms.toFixed(3), ms, draws, profile: digest(profile, pr.n['render(scene)']) };
      save();
      const sum = (where) => draws.filter((e) => e.where === where).reduce((a, e) => [a[0] + e.calls, a[1] + e.sub, a[2] + e.tris], [0, 0, 0]).map(Math.round).join('/');
      console.log(`${id}/${pose}: bench ${tm.ms.toFixed(2)} ms, render(scene) ${ms['render(scene)']} ms, shadow ${ms.shadow || 0} ms; meshes ${c.meshes} (${c.visibleMeshes} visible); calls/sub-draws/triangles: scene ${sum('scene')}, shadow ${sum('shadow')}, post ${sum('post')}`);
    }
  } finally {
    await close();
    save();
  }
}
console.log(`wrote ${out}`);
