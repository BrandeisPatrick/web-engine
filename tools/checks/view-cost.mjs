// What an option costs at a street view: the GPU-synchronised ms per frame (src/core/Bench.js bench()) of a city's
// views (a street-shots file's places with a `car`: the chase camera behind the car) under two or more query strings.
// The page is loaded afresh for each and the variants alternate over the rounds, so the machine's drift falls on all
// alike. Per view and variant: each round's ms (the median of --repeats benches), the rounds' median and lowest and
// their differences to the first variant's (the lowest is the better figure when something else used the machine for
// part of the job: a disturbed round is only ever slower), draw calls and triangles; with --hide=<name> each view is measured again with the scene's objects of that name hidden (that part's
// own cost), and each load's JS heap after its views (collected first; what the option holds in memory). A timing: one
// queue job on the GPU, quiet (tools/team/gpu-run.sh tools/team/quiet.sh).
//   node tools/checks/view-cost.mjs <page | city> <shots.json> --queries="off=&pilot&norelief;on=&pilot"
//     [--quality=mobile] [--size=WxH (the tier's bench size)] [--rounds=3] [--repeats=3] [--frames=30] [--hide=road-pieces] [--out=f.json]
import fs from 'node:fs';
import { isMain } from '../cli.mjs';
import { openPage, parseArgs } from './lib.mjs';
import { pageTotals } from '../../test/browser/playwright.config.mjs';

const BENCH_SIZE = { desktop: [2268, 1473], mobile: [1280, 720] }; // (bench/budgets.json)
const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** Resolves { views: { [view]: { [variant]: { ms: [], hidden: [], draws, tris } } }, heapMB: { [variant]: [] } }; prints the table. */
export async function viewCost(pageId, shots, variants, { quality = 'desktop', size = BENCH_SIZE[quality], rounds = 3, repeats = 3, frames = 30, hide = null } = {}) {
  const views = {}, heapMB = {};
  for (let k = 1; k <= rounds; k++) for (const [name, query] of variants) {
    const { page, errors, close } = await openPage(pageId, `autostart=1&quality=${quality}&nostream=1&notraffic&bench=1&size=${size[0]}x${size[1]}${query}`, { size });
    try {
      for (const sh of shots.filter((s) => s.car)) {
        const r = await page.evaluate(async ({ sh, frames, repeats, hide }) => {
          const h = window.__sample, game = h.game, o = game.world.offset;
          h.resume();
          game.placeCar(sh.car[0] - o.x, sh.car[1] - o.z, -sh.car[2] * Math.PI / 180); game.rig.snap();
          await new Promise((ok) => setTimeout(ok, 2500)); // the car settles, the place's levels of detail come in
          h.freeze(); await h.settle();
          const run = () => { h.render(); h.render(); const v = []; for (let i = 0; i < repeats; i++) v.push(h.bench(frames)); return v.sort((a, b) => a - b)[repeats >> 1]; };
          const out = { ms: run() }, i = h.info(), objs = [];
          out.draws = i.drawCalls; out.tris = i.triangles;
          if (hide) {
            h.engine.scene.traverse((m) => { if (m.name === hide && m.visible) objs.push(m); });
            for (const m of objs) m.visible = false;
            out.hidden = run();
            for (const m of objs) m.visible = true;
          }
          return out;
        }, { sh, frames, repeats, hide });
        const v = (views[sh.name] ||= {})[name] ||= { ms: [], hidden: [] };
        v.ms.push(+r.ms.toFixed(3)); if (hide) v.hidden.push(+r.hidden.toFixed(3)); v.draws = r.draws; v.tris = r.tris;
        console.log(`round ${k}  ${name}  ${sh.name}  ${r.ms.toFixed(2)} ms${hide ? `  (${hide} hidden ${r.hidden.toFixed(2)})` : ''}  ${r.draws} draws  ${r.tris} tris`);
      }
      (heapMB[name] ||= []).push(+((await page.evaluate(pageTotals)).heapMB || 0).toFixed(1));
      if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
    } finally { await close(); }
  }
  const first = variants[0][0];
  const sg = (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}`;
  console.log(`\n${quality} ${size[0]}x${size[1]}, ${rounds} rounds of ${repeats} x ${frames} frames, ms: the rounds' median and lowest (difference to '${first}')`);
  for (const [view, V] of Object.entries(views)) for (const [name] of variants) {
    const m = median(V[name].ms), lo = Math.min(...V[name].ms), part = hide ? V[name].ms.map((v, i) => v - V[name].hidden[i]) : [];
    console.log(`${view.padEnd(8)} ${name.padEnd(8)} median ${m.toFixed(2)} (${sg(m - median(V[first].ms))})  lowest ${lo.toFixed(2)} (${sg(lo - Math.min(...V[first].ms))})  rounds ${V[name].ms.join(' ')}${hide ? `  ${hide}: ${sg(median(part))} (${part.map((v) => v.toFixed(2)).join(' ')})` : ''}  ${V[name].draws} draws  ${V[name].tris} tris`);
  }
  console.log(`JS heap after the views, MB: ${variants.map(([name]) => `${name} ${median(heapMB[name]).toFixed(1)} (${heapMB[name].join(' ')})`).join('; ')}`);
  return { quality, size, views, heapMB };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [pageId, shotsFile] = a._;
  if (!shotsFile || typeof a.queries !== 'string') { console.log('usage: node tools/checks/view-cost.mjs <page | city> <shots.json> --queries="off=&pilot&norelief;on=&pilot" [--quality=mobile] [--size=WxH] [--rounds=3] [--repeats=3] [--frames=30] [--hide=name] [--out=f.json]'); process.exit(1); }
  const variants = a.queries.split(';').map((q) => { const i = q.indexOf('='); return [q.slice(0, i), q.slice(i + 1)]; });
  const quality = a.quality || 'desktop';
  const r = await viewCost(pageId, JSON.parse(fs.readFileSync(shotsFile, 'utf8')), variants, { quality, size: typeof a.size === 'string' ? a.size.split('x').map(Number) : BENCH_SIZE[quality], rounds: +a.rounds || 3, repeats: +a.repeats || 3, frames: +a.frames || 30, hide: typeof a.hide === 'string' ? a.hide : null });
  if (typeof a.out === 'string') fs.writeFileSync(a.out, JSON.stringify(r, null, 1));
  process.exit(0);
}
