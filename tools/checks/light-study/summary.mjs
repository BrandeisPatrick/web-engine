// The ratio table of light-ref.mjs's reports as text: node summary.mjs <out> golden noon
import fs from 'node:fs';
const [out, ...tags] = process.argv.slice(2);
const kinds = ['walls in shade', 'ground in shade', 'ground under trees', 'undersides', 'foot of walls and things (lowest 0.6 m)', 'ground in the sun, open (control)', 'walls in the sun (control)', 'trees (leaves and bark)'];
for (const tag of tags) {
  const r = JSON.parse(fs.readFileSync(`${out}/${tag}-report.json`, 'utf8')), L = r.light;
  console.log(`\n## ${tag}: sun ${L.sunEl.toFixed(1)} deg up, hour ${L.hours.toFixed(2)}; units check traced/game ${L.check.ratioLum} (rgb ${L.check.ratio}), sun ${L.check.sunRatioLum}; env x${L.envIntensity.toFixed(2)}`);
  console.log('| surface | view | pixels | game / traced (of sums) | median | 10th to 90th | colour r,g,b | sky seen | game E | traced E |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  const tot = {};
  for (const k of kinds) for (const v in r.views) {
    const t = r.views[v].table[k]; if (!t || !t.pixels) continue;
    console.log(`| ${k} | ${v} | ${t.pixels} | ${t.ratio} | ${t.median} | ${t.p10} to ${t.p90} | ${t.colour.join(', ')} | ${t.skySeen} | ${t.gameIndirect} | ${t.tracedIndirect} |`);
    const T = tot[k] || (tot[k] = { n: 0, g: 0, t: 0 }); T.n += t.pixels; T.g += t.gameIndirect * t.pixels; T.t += t.tracedIndirect * t.pixels;
  }
  console.log('\nall views together:'); for (const k in tot) console.log(`  ${k}: ${(tot[k].g / tot[k].t).toFixed(2)} (${tot[k].n} pixels)`);
  for (const v in r.views) { const V = r.views[v]; console.log(`${v}: exposure ${JSON.stringify(V.exposure)} sun seen ${JSON.stringify(V.sunSeen)} under trees sun game/traced ${V.table['ground under trees'].sunGame}/${V.table['ground under trees'].sunTraced} tris ${V.tris} noAlbedo ${V.noAlbedo}/${V.valid}`); }
}
