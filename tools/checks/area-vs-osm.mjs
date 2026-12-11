// A city's charted area (samples/<city>-drive/area.json: the core, districts, corridors, starts) drawn over the real
// roads of OpenStreetMap, before anything is baked: fetch the real roads of the box round every part (Overpass, through
// tools/bake-map.mjs, cached), draw the baked core as the game builds it, the real roads beyond it, each part's
// outline, each corridor's drive and backdrop widths and the named starts, and list every real road that leaves the
// charted area (class, name, place): the ends a design has to close. Look at the picture beside the real map. A map
// baked with --area (city.json v2) is drawn as built over its whole charted outline, the real roads beyond it.
//   node tools/checks/area-vs-osm.mjs <city> <out.png | out.svg> [--area=area.json] [--box=x0,z0,x1,z1] [--px=1600]
//        [--marks=marks.json  ([{ at: [x, z], t }])] [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { configure, overpass, ringRegion } from '../bake-map.mjs';
import { isMain } from '../cli.mjs';
import { drawMap } from './draw-map.mjs';
import { CITY_PAGE, cityMap, outDir, parseArgs, repoRoot, saveSvg, segDist } from './lib.mjs';

const CLS = '^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(residential|unclassified)$';
const LOOK = { motorway: ['#e8743b', 16], motorway_link: ['#d9a13a', 6], trunk: ['#6b6b6b', 12], primary: ['#6b6b6b', 11], secondary: ['#8a8a8a', 9], tertiary: ['#9c9c9c', 7] };
const circle = ([x, z, r]) => Array.from({ length: 49 }, (_, i) => [x + r * Math.cos(i * Math.PI / 24), z + r * Math.sin(i * Math.PI / 24)]);
const inRing = (x, z, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const lineDist = (x, z, l) => { let d = Infinity; for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(x, z, l[i - 1], l[i])); return d; };

/** Is (x, z) charted: in the core's box, a district's ring or circle, or a corridor's drive width? */
export function charted(area, bounds, x, z) {
  return area.parts.some((p) => (p.kind === 'core' ? x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ
    : p.ring ? inRing(x, z, p.ring) : p.circle ? Math.hypot(x - p.circle[0], z - p.circle[1]) <= p.circle[2] : p.line ? lineDist(x, z, p.line) <= p.drive : false));
}

/** The real roads round a city's area, the drawing's overlay and the roads that leave the charted area. */
export async function areaVsOsm({ name, data: c }, area, { refresh = false } = {}) {
  const B = c.bounds, pts = [[B.minX, B.minZ], [B.maxX, B.maxZ]];
  for (const p of area.parts) for (const q of p.ring || (p.circle ? circle(p.circle) : null) || (p.line || []).flatMap(([x, z]) => [[x - p.backdrop, z - p.backdrop], [x + p.backdrop, z + p.backdrop]])) pts.push(q);
  const box = [Math.min(...pts.map((q) => q[0])) - 100, Math.min(...pts.map((q) => q[1])) - 100, Math.max(...pts.map((q) => q[0])) + 100, Math.max(...pts.map((q) => q[1])) + 100].map(Math.round);
  configure({ lat: c.center.lat, lon: c.center.lon, box, cache: outDir('osm-cache'), refresh, ua: 'web-engine-map-check/1.0' });
  const R = 6378137, DEG = Math.PI / 180, COS = Math.cos(c.center.lat * DEG);
  const bb = [c.center.lat - box[3] / (DEG * R), c.center.lon + box[0] / (DEG * R * COS), c.center.lat - box[1] / (DEG * R), c.center.lon + box[2] / (DEG * R * COS)].map((v) => v.toFixed(6)).join(',');
  const res = await overpass(`${name}-area-roads`, `(way["highway"~"${CLS}"](${bb}););out body geom;`);
  if (!res) throw new Error('no Overpass mirror answered');
  const proj = (g) => [(g.lon - c.center.lon) * DEG * R * COS, -(g.lat - c.center.lat) * DEG * R];
  const real = res.elements.filter((w) => w.geometry && (w.tags || {}).area !== 'yes').map((w) => ({ c: w.tags.highway, n: w.tags.name || '', p: w.geometry.map(proj) }));
  const C = c.charted && ringRegion(c.charted); // a map baked with --area: its charted outline is drawn as built
  const inCore = (q) => (C ? C.inside(q[0], q[1]) : q[0] > B.minX && q[0] < B.maxX && q[1] > B.minZ && q[1] < B.maxZ);
  const lines = [], ends = [];
  for (const p of area.parts) if (p.line) lines.push({ p: p.line, w: 2 * p.backdrop, color: '#7a4fd0', op: 0.08 }, { p: p.line, w: 2 * p.drive, color: '#7a4fd0', op: 0.25 });
  for (const r of real) { // the real roads beyond the core (the core is drawn as baked), and where each leaves the charted area
    const [color, w] = LOOK[r.c] || LOOK[r.c.replace('_link', '')] || ['#b9b4aa', 5];
    let run = [];
    for (const q of r.p) { if (inCore(q)) { if (run.length > 1) lines.push({ p: run, w, color }); run = []; } else run.push(q); }
    if (run.length > 1) lines.push({ p: run, w, color });
    for (let i = 1; i < r.p.length; i++) {
      const a = r.p[i - 1], b = r.p[i], ia = C ? inCore(a) : charted(area, B, a[0], a[1]), ib = C ? inCore(b) : charted(area, B, b[0], b[1]);
      if (ia !== ib) ends.push({ c: r.c, n: r.n, at: [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)], out: ia ? [b[0] - a[0], b[1] - a[1]] : [a[0] - b[0], a[1] - b[1]] });
    }
  }
  if (C) for (const q of C.rings) lines.push({ p: [...q, q[0]], w: 12, color: '#222', op: 0.85 });
  for (const p of area.parts) {
    if (C && p.kind === 'core') continue;
    const q = p.kind === 'core' ? [[B.minX, B.minZ], [B.maxX, B.minZ], [B.maxX, B.maxZ], [B.minX, B.maxZ], [B.minX, B.minZ]] : p.ring ? [...p.ring, p.ring[0]] : p.circle ? circle(p.circle) : null;
    if (q) lines.push({ p: q, w: 12, color: p.kind === 'core' ? '#222' : '#c0178c', op: 0.85 });
    else lines.push({ p: p.line, w: 5, color: '#4b1fa8', op: 0.9 });
  }
  const mid = (q) => q.reduce((s, v) => [s[0] + v[0] / q.length, s[1] + v[1] / q.length], [0, 0]);
  const labels = area.parts.filter((p) => p.kind !== 'core').map((p) => ({ at: p.ring ? mid(p.ring) : p.circle ? p.circle.slice(0, 2) : p.line[p.line.length >> 1], t: p.name, color: '#7a0f5c', size: 20 }));
  const seen = new Set();
  for (const r of real) { // street names beyond the core, one per name and 500 m
    if (!r.n || !LOOK[r.c] || r.c === 'motorway_link') continue;
    const m = r.p[r.p.length >> 1], k = r.n + Math.round(m[0] / 500) + Math.round(m[1] / 500);
    if (!inCore(m) && !seen.has(k)) { seen.add(k); labels.push({ at: m, t: r.n.replace(/ (North|South)(east|west)$/, ''), color: '#333', size: 11 }); }
  }
  const legend = [['#222', C ? 'the charted outline (baked map, drawn as built)' : 'the core (baked map, drawn as built)', 0.85], ['#c0178c', 'district outline', 0.85], ['#7a4fd0', 'corridor: drive width, backdrop width (pale)', 0.35],
    ['#e8743b', 'real freeway', 1], ['#d9a13a', 'real ramp', 1], ['#6b6b6b', 'real main road', 1], ['#b9b4aa', 'real local street', 1], ['#111', 'named start', 1]];
  return { box, real, ends, labels, overlay: { lines, marks: (area.starts || []).map((s) => ({ at: s.p, t: `start: ${s.name}` })), legend } };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [city, out] = a._;
  if (!out) { console.log('usage: node tools/checks/area-vs-osm.mjs <city> <out.png | out.svg> [--area=area.json] [--box=x0,z0,x1,z1] [--px=1600] [--marks=marks.json] [--refresh]'); process.exit(1); }
  const map = cityMap(city), area = JSON.parse(fs.readFileSync(a.area || path.join(repoRoot, 'samples', CITY_PAGE[map.name] || `${map.name}-drive`, 'area.json'), 'utf8'));
  const r = await areaVsOsm(map, area, { refresh: !!a.refresh });
  if (a.marks) r.overlay.marks.push(...JSON.parse(fs.readFileSync(a.marks, 'utf8')));
  const box = a.box ? a.box.split(',').map(Number) : r.box, px = +a.px || 1600, k = px / (box[2] - box[0]);
  const d = drawMap(map.data, { box, px, overlay: r.overlay, title: `${map.name}: the charted area over the real roads` });
  const text = r.labels.map((l) => `<text x="${((l.at[0] - box[0]) * k).toFixed(0)}" y="${((l.at[1] - box[1]) * k).toFixed(0)}" font-family="Helvetica" font-weight="${l.size > 12 ? 'bold' : 'normal'}" font-size="${l.size}" fill="${l.color}" stroke="#fff" stroke-width="3" paint-order="stroke">${l.t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
  await saveSvg(d.svg.replace(/<\/svg>$/, `${text}</svg>`), out, d.w, d.h);
  console.log(`wrote ${out} (${d.w} x ${d.h}), box ${box}`);
  const by = {};
  for (const e of r.ends) (by[e.c] ||= []).push(e);
  console.log(`-- real roads that leave the charted area: ${r.ends.length}`);
  for (const [c, l] of Object.entries(by).sort((x, y) => y[1].length - x[1].length)) {
    console.log(`   ${String(l.length).padStart(4)}  ${c}`);
    if (LOOK[c] || /_link$/.test(c)) for (const e of l) console.log(`           ${(e.n || '(no name)').slice(0, 40).padEnd(40)} at ${e.at}`);
  }
}
