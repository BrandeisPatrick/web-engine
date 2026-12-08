// Draw a baked map as the game builds its roads: north up, each road at its real paved width (roadStyle) over its
// sidewalks, footpaths, parks, car parks with their aisles and rows of bays, plazas, water, buildings, rail, bike lanes
// green, decks outlined dark, freeways orange, the main roads named, a 200 m scale. With an overlay (map-vs-osm.mjs and
// ground-vs-osm.mjs write one) its picture, lines and marks go on top, with a legend. For a side-by-side with the real
// place, set the same box on an OpenStreetMap view.
//   node tools/checks/draw-map.mjs <city | city.json> <out.png | out.svg> [--box=x0,z0,x1,z1] [--px=1600]
//        [--overlay=overlay.json] [--title="..."]
import { roadStyle } from '../../src/world/RoadNetwork.js';
import { BAY, BIKE } from '../../src/world/standard.js';
import { cityMap, parseArgs, saveSvg } from './lib.mjs';
import { isMain } from '../cli.mjs';
import fs from 'node:fs';

const ORDER = ['service', 'living_street', 'residential', 'unclassified', 'road', 'tertiary', 'tertiary_link', 'secondary', 'secondary_link',
  'primary', 'primary_link', 'busway', 'trunk', 'trunk_link', 'motorway_link', 'motorway'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * The SVG of a baked map. box: [x0, z0, x1, z1] in the bake frame (default the map's bounds); px: the picture's width.
 * overlay: { image: { href, box } a picture over the map's ground, lines: [{ p, w (m), color, op }], marks: [{ at: [x, z],
 * t }], legend: [[color, text, opacity]] }.
 * @returns {{ svg: string, w: number, h: number }}
 */
export function drawMap(d, { box, px = 1600, overlay, title } = {}) {
  const B = d.bounds, [x0, z0, x1, z1] = box || [B.minX, B.minZ, B.maxX, B.maxZ];
  const W = px, k = W / (x1 - x0), H = Math.round((z1 - z0) * k);
  const P = (p) => p.map(([x, z]) => `${((x - x0) * k).toFixed(1)},${((z - z0) * k).toFixed(1)}`).join(' ');
  const fw = (r) => /^motorway/.test(r.c) || (/^trunk/.test(r.c) && (r.ex || /_link$/.test(r.c)));
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#eeebe3"/>`;
  const area = (list, fill) => { for (const p of list || []) s += `<path d="${[p.p, ...(p.hl || [])].map((q) => `M${P(q)}Z`).join('')}" fill="${fill}" fill-rule="evenodd"/>`; };
  area(d.parks, '#cfe5c0'); area(d.parking, '#c9c6c0'); area(d.plazas, '#e6dccb'); area(d.water, '#a9cbe8');
  (d.parking || []).forEach((l, i) => { // a car park's aisles (lot.a), each between its rows of bays, inside the lot
    if (!l.a) return;
    s += `<clipPath id="lot${i}"><path d="${[l.p, ...(l.hl || [])].map((q) => `M${P(q)}Z`).join('')}" clip-rule="evenodd"/></clipPath><g clip-path="url(#lot${i})">`;
    for (const a of l.a) s += `<polyline points="${P(a)}" fill="none" stroke="#9f9b93" stroke-width="${(2 * (BAY.aisle / 2 + BAY.stall) * k).toFixed(1)}" stroke-dasharray="${(0.3 * k).toFixed(2)} ${((BAY.pitch - 0.3) * k).toFixed(2)}"/><polyline points="${P(a)}" fill="none" stroke="#dcd9d2" stroke-width="${(BAY.aisle * k).toFixed(1)}"/>`;
    s += '</g>';
  });
  if (overlay && overlay.image) { const [a, b, c, e] = overlay.image.box; s += `<image href="${overlay.image.href}" x="${(a - x0) * k}" y="${(b - z0) * k}" width="${(c - a) * k}" height="${(e - b) * k}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`; }
  for (const b of d.buildings || []) s += `<polygon points="${P(b.p)}" fill="#d6d1c7" stroke="#bdb7aa" stroke-width="0.5"/>`;
  for (const r of d.roads) { // sidewalks under the roads, footpaths as the game draws them
    if (!r.p || r.p.length < 2 || r.b) continue;
    const st = roadStyle(r);
    if (st.minor && !st.drivable) s += `<polyline points="${P(r.p)}" fill="none" stroke="#c4ad8a" stroke-width="${Math.max(1, 2 * st.hw * k).toFixed(1)}" stroke-linejoin="round"/>`;
    else if (st.sidewalk) s += `<polyline points="${P(r.p)}" fill="none" stroke="#e2ded6" stroke-width="${(2 * (st.hw + st.sidewalk) * k).toFixed(1)}" stroke-linejoin="round"/>`;
  }
  for (const deck of [false, true]) for (const c of ORDER) for (const r of d.roads) {
    if (r.c !== c || !!r.b !== deck || !r.p || r.p.length < 2) continue;
    const st = roadStyle(r), w = 2 * st.hw * k;
    if (st.minor && !st.drivable) continue;
    s += deck ? `<polyline points="${P(r.p)}" fill="none" stroke="#333" stroke-width="${(w + 2.4).toFixed(1)}" stroke-linecap="butt"/>`
      : `<polyline points="${P(r.p)}" fill="none" stroke="#9a958a" stroke-width="${(w + 1).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    s += `<polyline points="${P(r.p)}" fill="none" stroke="${fw(r) ? (/_link$/.test(c) ? '#f2a65a' : '#e8743b') : '#fff'}" stroke-width="${w.toFixed(1)}" stroke-linecap="${deck ? 'butt' : 'round'}" stroke-linejoin="round"/>`;
  }
  for (const r of d.roads) { // bike lanes (roadStyle: a street's shoulder BIKE.min m or wider) in green
    if (!r.bk || !r.p || r.p.length < 2) continue;
    const st = roadStyle(r);
    st.sh.forEach((w, side) => {
      if (w < BIKE.min) return;
      const o = (side ? 1 : -1) * (st.hw - st.parkW - w / 2), q = r.p.map((p, i) => {
        const a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(r.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [p[0] - ((b[1] - a[1]) / l) * o, p[1] + ((b[0] - a[0]) / l) * o];
      });
      s += `<polyline points="${P(q)}" fill="none" stroke="#2f9e4f" stroke-width="${Math.max(1, w * k).toFixed(1)}" stroke-linejoin="round"/>`;
    });
  }
  for (const r of d.rail || []) s += `<polyline points="${P(r.p)}" fill="none" stroke="#555" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  const seen = new Set();
  for (const r of d.roads) {
    if (!r.n || !['motorway', 'trunk', 'primary', 'secondary'].includes(r.c)) continue;
    const m = r.p[Math.floor(r.p.length / 2)], key = r.n + Math.round(m[0] / 350) + Math.round(m[1] / 350), X = (m[0] - x0) * k, Z = (m[1] - z0) * k;
    if (seen.has(key) || X < 0 || Z < 0 || X > W || Z > H) continue;
    seen.add(key);
    s += `<text x="${X.toFixed(0)}" y="${Z.toFixed(0)}" font-family="Helvetica" font-size="${r.c === 'motorway' ? 15 : 11}" fill="#222" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(r.n)}</text>`;
  }
  if (overlay) {
    for (const o of overlay.lines || []) s += `<polyline points="${P(o.p)}" fill="none" stroke="${o.color}" stroke-opacity="${o.op || 0.9}" stroke-width="${(o.w * k).toFixed(1)}" stroke-linecap="butt"/>`;
    for (const m of overlay.marks || []) { const X = (m.at[0] - x0) * k, Z = (m.at[1] - z0) * k; s += `<circle cx="${X}" cy="${Z}" r="9" fill="#111" stroke="#fff" stroke-width="3"/><text x="${X + 14}" y="${Z + 5}" font-family="Helvetica" font-weight="bold" font-size="15" fill="#111" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(m.t)}</text>`; }
  }
  const lg = (overlay && overlay.legend) || [];
  if (title || lg.length) {
    const bw = 560, bh = 16 + (title ? 30 : 0) + lg.length * 28;
    s += `<g font-family="Helvetica" font-size="17" font-weight="bold"><rect x="${W - bw - 14}" y="14" width="${bw}" height="${bh}" fill="#fff" fill-opacity="0.93" stroke="#888"/>` + (title ? `<text x="${W - bw}" y="40" font-size="19">${esc(title)}</text>` : '');
    lg.forEach(([c, text, op], i) => { const y = 26 + (title ? 30 : 0) + i * 28; s += `<rect x="${W - bw}" y="${y}" width="34" height="14" fill="${c}" fill-opacity="${op}"/><text x="${W - bw + 44}" y="${y + 13}">${esc(text)}</text>`; });
    s += '</g>';
  }
  s += `<line x1="20" y1="${H - 20}" x2="${20 + 200 * k}" y2="${H - 20}" stroke="#000" stroke-width="2"/><text x="20" y="${H - 26}" font-family="Helvetica" font-size="13">200 m</text></svg>`;
  return { svg: s, w: W, h: H };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), [city, out] = a._;
  if (!out) { console.log('usage: node tools/checks/draw-map.mjs <city | city.json> <out.png | out.svg> [--box=x0,z0,x1,z1] [--px=1600] [--overlay=f.json] [--title=...]'); process.exit(1); }
  const { data } = cityMap(city);
  const { svg, w, h } = drawMap(data, { box: a.box ? a.box.split(',').map(Number) : null, px: +a.px || 1600, overlay: a.overlay ? ((j) => j.overlay || j)(JSON.parse(fs.readFileSync(a.overlay, 'utf8'))) : null, title: a.title });
  await saveSvg(svg, out, w, h);
  console.log(`wrote ${out} (${w} x ${h})`);
}
