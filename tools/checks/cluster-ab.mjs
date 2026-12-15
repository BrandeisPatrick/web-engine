// Cluster LOD against the hand-made levels on a city page with landmarks (Atlanta): page variants (default: the page
// as it loads, cluster LOD and the desktop's dense hierarchies; `levels`: ?noclod, the three hand-made levels) loaded in
// turn, round after round, per tier. Views: the page's bench poses and two of each landmark (its foot, as a car sees it,
// and 500 m off), each measured as `npm run perf` measures (the bench harness: GPU-synchronised ms of live frames, the
// median of --repeats runs), with the frame's draw calls and triangles, the draws the GPU gets (WebGL calls, and
// sub-draws: a multi-draw call counts each of its draws), the cluster batch's cut (clusters, triangles),
// the CPU ms of its update (60 updates while the view turns 0.2 degrees a step: the cut and the index rewrite every
// frame), the landmarks' buffers' bytes; a picture of each view per variant and its difference from the first variant's
// (tools/checks/pictures.mjs: share of pixels over 8 of 255). --pass=<landmark>: a slow pass by it instead, a step
// every --step metres from 900 m before to 150 m past, 40 m beside it at eye height: at each step the share of pixels
// that the change of detail alone changes (the picture with the last step's choice held against the one with the new
// choice: a pop or a crack is a spike), and with --shots pictures every 25 steps and at each step over 0.5 %.
// It measures time: run it in the GPU queue under quiet.sh (docs/CHECKS.md).
//   node tools/checks/cluster-ab.mjs [--page=atlanta-drive] [--tiers=desktop,mobile] [--variants=clod:,levels:noclod]
//     [--rounds=2] [--repeats=5] [--only=text,...] [--pass=capitol [--step=6] [--scale=1] [--shots]] [--out=dir]
//   (--scale: the pass compares pictures at 1 / scale of the drawing size; 1, full size, sees a single level's pop)
import fs from 'node:fs';
import path from 'node:path';
import { launchChrome, startVite, resolvePage, loadSample, watchErrors, evalStep } from '../../test/browser/playwright.config.mjs';
import { diffPictures } from './pictures.mjs';
import { outDir, parseArgs, repoRoot } from './lib.mjs';

const a = parseArgs(), page = a.page || 'atlanta-drive', tiers = (a.tiers || 'desktop,mobile').split(',');
const variants = (a.variants || 'clod:,levels:noclod').split(',').map((v) => [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]);
const ROUNDS = +a.rounds || 2, REPEATS = +a.repeats || 5, OUT = a.out || outDir('cluster-ab');
const SIZE = { desktop: [2268, 1473], mobile: [1280, 720] };
const city = page.replace(/-drive$/, ''), man = JSON.parse(fs.readFileSync(path.join(repoRoot, `samples/public/${city}/landmarks/landmarks.json`), 'utf8'));
const marks = Object.entries(man.landmarks).map(([id, L]) => ({ id, x: L.origin[0], z: L.origin[1], h: L.height, r: L.footprint_radius }));
const median = (v) => { const s = [...v].sort((p, q) => p - q); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

// in the page: place the camera (a bench pose, or bake-frame eye and target with heights over the ground); a custom
// place starts from the first pose (the loop frozen, the picture held still) unless `moved` (a pass's next step)
function place({ pose, eye, target, moved }) {
  const s = window.__sample, w = s.game.world, o = w.offset, cam = s.engine.camera;
  if (pose) return s.pose(pose);
  if (!moved) s.pose(s.poses[0]);
  const gy = (x, z) => w.getGroundHeight(x - o.x, z - o.z);
  cam.position.set(eye[0] - o.x, gy(eye[0], eye[2]) + eye[1], eye[2] - o.z); cam.up.set(0, 1, 0);
  cam.lookAt(target[0] - o.x, gy(target[0], target[2]) + target[1], target[2] - o.z); cam.fov = 62; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (s.game.hideCar) s.game.hideCar();
  return 'custom';
}
// the draws the GPU gets in one frame, counted on the WebGL context: calls, and sub-draws (a WEBGL_multi_draw call is
// one call of `drawcount` draws, which ANGLE on Metal may issue one by one)
function glDraws(s) {
  const gl = s.engine.renderer.getContext();
  if (!gl.__ab) {
    const n = gl.__ab = { calls: 0, sub: 0 }, wrap = (o, f, sub) => { const g = o[f]; if (g) o[f] = function (...x) { n.calls++; n.sub += sub(x); return g.apply(this, x); }; };
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) wrap(gl, f, () => 1);
    const md = gl.getExtension('WEBGL_multi_draw');
    if (md) for (const f of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) wrap(md, f, (x) => x[x.length - 1]);
  }
  gl.__ab.calls = gl.__ab.sub = 0;
  s.render();
  return { ...gl.__ab };
}
async function measure({ view, repeats }) {
  const s = window.__sample, w = s.game.world, cam = s.engine.camera, lm = w.landmarks && w.landmarks.clusters;
  place(view); await s.settle();
  const ms = []; for (let i = 0; i < repeats; i++) ms.push(s.bench(24));
  const info = s.info(), out = { ms, drawCalls: info.drawCalls, triangles: info.triangles, gl: glDraws(s) };
  if (lm) { // the update's CPU cost while the view turns (the cut and the index rewrite every step), then back
    const t = [], q = cam.quaternion.clone();
    out.cut = { clusters: lm.stats.clusters, triangles: lm.stats.triangles, caster: lm.stats.casterTriangles };
    for (let i = 0; i < 60; i++) { cam.rotateY(0.0035); cam.updateMatrixWorld(); w.landmarks.update(0, cam.position); t.push(lm.stats.ms); }
    cam.quaternion.copy(q); cam.updateMatrixWorld(); w.landmarks.update(0, cam.position);
    out.cpu = { mean: t.reduce((p, x) => p + x, 0) / t.length, max: Math.max(...t) };
  }
  // the landmarks' buffers: every mesh's attributes and index, and the index's source copy both ways keep
  out.bytes = 0;
  w.landmarks.group.traverse((m) => { if (!m.isMesh) return; const g = m.geometry; out.bytes += 2 * g.index.array.byteLength; for (const k in g.attributes) out.bytes += g.attributes[k].array.byteLength; });
  s.render();
  return out;
}
// a pass, one step in two calls: the camera t metres along a line 40 m off the landmark (across its line to the map's
// centre), looking at it, the world settled there with the landmarks' choice of detail held (the picture as the last
// step's cut or levels draw it here: A); then the choice made again (B). The share of pixels that change from A to B
// is what the change of detail alone does at this step: a pop, or a crack opening, not the motion's own change
function passHold({ id, t, first, scale }) {
  const s = window.__sample, w = s.game.world, P = w.landmarks, L = P.marks.find((m) => m.id === id);
  const d = Math.hypot(L.x, L.z) || 1, ex = L.x - (L.x / d) * 40 - (L.z / d) * t, ez = L.z - (L.z / d) * 40 + (L.x / d) * t;
  place({ eye: [ex, 1.7, ez], target: [L.x, 60, L.z], moved: !first });
  window.__abUpdate ||= P.update; P.update = () => {};
  return s.settle().then(() => { s.render(); s.render(); const c = s.capture(scale); window.__abA = { ...c, data: c.data.slice() }; });
}
function passPick({ id, t, scale }) {
  const s = window.__sample, w = s.game.world, P = w.landmarks, lm = P.clusters;
  P.update = window.__abUpdate; P.update(0, s.engine.camera.position);
  for (let i = 0; i < 4; i++) s.render(); // the shadow maps' 2-, 3- and 4-frame schedules see the new choice too
  return { t, pop: s.diff(window.__abA, s.capture(scale)).pctOver8, detail: lm ? lm.stats.triangles : P.levels()[id], ms: lm ? lm.stats.ms : null };
}

const vite = await startVite(), browser = await launchChrome(), rows = [];
try {
  const pagePath = await resolvePage(vite, page);
  for (const tier of tiers) {
    const [W, H] = SIZE[tier];
    for (let round = 1; round <= ROUNDS; round++) for (const [name, query] of variants) {
      const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const pg = await context.newPage(), errors = watchErrors(pg);
      try {
        const s = await loadSample(pg, `${vite.base}${pagePath}?bench=1&size=${W}x${H}&quality=${tier}${query ? `&${query}` : ''}`, errors);
        if (s.status !== 'ready') throw new Error(`${tier} ${name}: ${s.note} ${errors.join('; ')}`);
        await pg.addScriptTag({ content: `${place}\n${glDraws}` }); // measure() and the pass call them in the page
        if (a.pass) {
          const r = [], step = +a.step || 6, dir = path.join(OUT, tier, `pass-${a.pass}`);
          fs.mkdirSync(dir, { recursive: true });
          for (let t = -900, i = 0; t <= 150; t += step, i++) {
            await evalStep(pg, errors, s, passHold, { id: a.pass, t, first: i === 0, scale: +a.scale || 1 }, { what: `pass ${t}` });
            const shot = (k) => pg.screenshot({ path: path.join(dir, `${String(t).padStart(4, '0')}.${name}.${k}.jpg`), type: 'jpeg', quality: 80 });
            if (a.shots && round === 1 && i % 25 === 0) await shot('a');
            const x = await evalStep(pg, errors, s, passPick, { id: a.pass, t, scale: +a.scale || 1 }, { what: `pass ${t}` });
            if (a.shots && round === 1 && (i % 25 === 0 || (i && x.pop > 0.5))) await shot('b');
            r.push(x);
          }
          rows.push({ tier, name, round, pass: r });
          const p = r.slice(1), top = p.reduce((m, x) => (x.pop > m.pop ? x : m), p[0]);
          console.log(`${tier} ${name} r${round} pass ${a.pass}: the change of detail alone changes at most ${top.pop.toFixed(2)} % of the pixels (at ${top.t} m, ${top.detail}); steps over 0.5 %: ${p.filter((x) => x.pop > 0.5).map((x) => `${x.t} m ${x.pop.toFixed(2)} %`).join(', ') || 'none'}${r[0].ms != null ? `; update ms mean ${(r.reduce((q, x) => q + x.ms, 0) / r.length).toFixed(3)}, max ${Math.max(...r.map((x) => x.ms)).toFixed(3)}` : ''}`);
          continue;
        }
        const poses = await evalStep(pg, errors, s, () => window.__sample.poses.slice());
        const views = [...poses.map((p) => ({ name: p, pose: p })), ...marks.flatMap((m) => {
          const ang = Math.atan2(-m.z, -m.x), at = (dd) => [m.x + Math.cos(ang) * dd, 1.7, m.z + Math.sin(ang) * dd];
          return [{ name: `${m.id}-foot`, eye: at(m.r + 30), target: [m.x, 1.7 + (m.r + 30) * Math.tan(27 * Math.PI / 180), m.z] }, { name: `${m.id}-500`, eye: at(500), target: [m.x, m.h * 0.42, m.z] }];
        })].filter((v) => !a.only || a.only.split(',').some((t) => v.name.includes(t)));
        for (const view of views) {
          const r = await evalStep(pg, errors, s, measure, { view, repeats: REPEATS }, { ms: 300000, what: view.name });
          const dir = path.join(OUT, tier); fs.mkdirSync(dir, { recursive: true });
          if (round === 1) await pg.screenshot({ path: path.join(dir, `${view.name}.${name}.png`) });
          rows.push({ tier, name, round, view: view.name, ...r, ms: median(r.ms), runs: r.ms });
          console.log(`${tier} ${name} r${round} ${view.name.padEnd(22)} ${median(r.ms).toFixed(2)} ms  ${r.drawCalls} calls (gl ${r.gl.calls}, sub-draws ${r.gl.sub})  ${r.triangles} tris${r.cut ? `  cut ${r.cut.clusters} cl ${r.cut.triangles} tri, shadow ${r.cut.caster}  cpu ${r.cpu.mean.toFixed(3)}/${r.cpu.max.toFixed(3)} ms` : ''}  ${(r.bytes / 1048576).toFixed(2)} MB`);
        }
        if (errors.length) console.log(`  errors: ${errors.join('; ')}`);
      } finally { await context.close().catch(() => {}); }
    }
  }
} finally { await browser.close(); await vite.close(); }
fs.writeFileSync(path.join(OUT, `${a.pass ? `pass-${a.pass}` : 'ab'}-${tiers.join('-')}.json`), JSON.stringify(rows, null, 1));
if (!a.pass) { // the summary: per tier and view, each variant's median over rounds, and the picture against the first
  for (const tier of tiers) {
    console.log(`\n${tier}: view, then per variant ms (median of rounds) / calls (GPU sub-draws) / triangles; picture change against ${variants[0][0]}`);
    for (const view of [...new Set(rows.filter((r) => r.tier === tier).map((r) => r.view))]) {
      const cells = [];
      for (const [name] of variants) {
        const rs = rows.filter((r) => r.tier === tier && r.view === view && r.name === name);
        if (!rs.length) continue;
        let pic = '';
        if (name !== variants[0][0]) { const d = await diffPictures(path.join(OUT, tier, `${view}.${variants[0][0]}.png`), path.join(OUT, tier, `${view}.${name}.png`)); pic = ` pic ${d.changed}`; }
        cells.push(`${name} ${median(rs.map((r) => r.ms)).toFixed(2)} ms / ${rs[0].drawCalls} (${rs[0].gl.sub}) / ${rs[0].triangles}${pic}`);
      }
      console.log(`  ${view.padEnd(22)} ${cells.join('  |  ')}`);
    }
  }
}
console.log(`\nout: ${OUT}`);
