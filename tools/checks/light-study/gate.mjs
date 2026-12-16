// The gate's table: an indirect light over the traced one, all views together, by kind of surface.
//   node gate.mjs <stage-1 out> <gate out> <tag> [<tag> ...]
import fs from 'node:fs';
const [old, out, ...tags] = process.argv.slice(2);
const kinds = ['walls in shade', 'ground in shade', 'ground under trees', 'undersides', 'foot of walls and things (lowest 0.6 m)', 'trees (leaves and bark)', 'ground in the sun, open (control)'];
const sum = (views, pick) => { const T = {}; for (const v in views) { const tb = pick(views[v]); if (!tb) continue; for (const k of kinds) { const t = tb[k]; if (!t || !t.pixels) continue; const a = T[k] || (T[k] = { n: 0, g: 0, t: 0, lo: Infinity, hi: -Infinity, med: [] }); a.n += t.pixels; a.g += t.gameIndirect * t.pixels; a.t += t.tracedIndirect * t.pixels; a.lo = Math.min(a.lo, t.p10); a.hi = Math.max(a.hi, t.p90); a.med.push(t.median); } } return T; };
const cell = (a) => (a ? `${(a.g / a.t).toFixed(2)} (${Math.min(...a.med).toFixed(2)} to ${Math.max(...a.med).toFixed(2)})` : '-');
for (const tag of tags) {
  const r = JSON.parse(fs.readFileSync(`${out}/${tag}-report.json`, 'utf8')), o = fs.existsSync(`${old}/${tag}-report.json`) ? JSON.parse(fs.readFileSync(`${old}/${tag}-report.json`, 'utf8')) : null;
  const L = r.light; console.log(`\n### ${tag}: hour ${L.hours.toFixed(2)}, sun ${L.sunEl.toFixed(1)} degrees up; units check traced / game ${L.check.ratioLum}; views ${Object.keys(r.views).join(', ')}`);
  const T0 = o ? sum(o.views, (v) => v.table) : {}, Tg = sum(r.views, (v) => v.table), Td = sum(r.views, (v) => v.volume && v.volume.desktop), Tm = sum(r.views, (v) => v.volume && v.volume.mobile);
  console.log('| surface | pixels | today (stage 1) | the store, desktop | the store, phone | in the game |'); console.log('|---|---|---|---|---|---|');
  for (const k of kinds) console.log(`| ${k} | ${Tg[k] ? Tg[k].n : 0} | ${cell(T0[k])} | ${cell(Td[k])} | ${cell(Tm[k])} | ${cell(Tg[k])} |`);
  for (const v in r.views) { const V = r.views[v]; if (!V.table) continue; console.log(`${v}: walls in shade p10..p90 in game ${V.table['walls in shade'].p10}..${V.table['walls in shade'].p90}, store ${V.volume.desktop['walls in shade'].p10}..${V.volume.desktop['walls in shade'].p90}; colour (walls) ${V.table['walls in shade'].colour}; ground in shade ${V.table['ground in shade'].p10}..${V.table['ground in shade'].p90}; sun seen ${JSON.stringify(V.sunSeen)}`); }
}
