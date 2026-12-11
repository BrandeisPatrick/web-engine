// The real roads against our baked map: fetch every road in the map's box from OpenStreetMap (Overpass, through
// tools/bake-map.mjs, cached), walk each one every 4 m and report what the baked map
//   - leaves out (no baked road of the same direction within 4 m), with the real road's reason when it has one:
//     tunnel, covered, below ground, private;
//   - builds narrower than its real lane count (fewer lanes and narrower than 3 m a real lane);
//   - builds as an expressway (shoulders, no sidewalk) where the real road is a one-way main street;
//   - builds as a freeway or ramp where the real map has no road at all (25 m or more).
// Pieces shorter than 8 m are not counted. Chicago's lower street level and New York's tunnels are left out on purpose
// (the game has one street level) and are counted apart (LEFT_OUT_ON_PURPOSE), and so are the ways the city's map edits drop. With --png it draws the map with the
// findings on it (draw-map.mjs). From the owner's "Look at your map": the check that found the holes in Atlanta's
// freeway, the 7-lane freeway squeezed to one lane, and main streets built as expressways (docs/BUILD_STORY.md).
//   node tools/checks/map-vs-osm.mjs <city | city.json> [--png=out.png] [--json=out.json] [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { configure, overpass, ringRegion, roadsJob } from '../bake-map.mjs';
import { isMain } from '../cli.mjs';
import { drawMap } from './draw-map.mjs';
import { cityMap, mapEdits, outDir, parseArgs, saveSvg, segDist } from './lib.mjs';

const CLS = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential)$/;
const NOT_DRIVEN = new Set(['footway', 'steps', 'path', 'cycleway', 'pedestrian', 'track']);
const STEP = 4, TOL = 4, MARGIN = 6, CELL = 40, LANE = { motorway: 3.7, motorway_link: 3.7, trunk: 3.6 };
/** What a city leaves out on purpose: a real road it matches is drawn blue and counted apart. */
export const LEFT_OUT_ON_PURPOSE = {
  chicago: (l) => /Lower|Randolph Drive|Water Street|Beaubien|Garvey|Field Boulevard|East Lake Street/.test(l.name) || (l.why === 'other' && /^trunk/.test(l.cls)),
  nyc: (l) => l.name === 'Park Avenue Tunnel' || l.cls === 'motorway',
};

/**
 * A lookup over polylines [[points, id], ...]: nearest(x, z, ux, uz) -> [distance, id] of the nearest segment running
 * the way (ux, uz) does, within about one CELL (a road crossing over or under is not this road).
 */
function segmentIndex(lines) {
  const grid = new Map();
  for (const [p, id] of lines) for (let k = 0; k + 1 < p.length; k++) {
    const a = p[k], b = p[k + 1];
    for (let gx = Math.floor(Math.min(a[0], b[0]) / CELL) - 1; gx <= Math.floor(Math.max(a[0], b[0]) / CELL) + 1; gx++)
      for (let gz = Math.floor(Math.min(a[1], b[1]) / CELL) - 1; gz <= Math.floor(Math.max(a[1], b[1]) / CELL) + 1; gz++) {
        const key = `${gx},${gz}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push([a, b, id]);
      }
  }
  return (x, z, ux, uz) => {
    let best = Infinity, bi = -1;
    for (const [a, b, i] of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
      if (!l || Math.abs(dx * ux + dz * uz) < 0.8 * Math.sqrt(l)) continue;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)), d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
      if (d < best) { best = d; bi = i; }
    }
    return [best, bi];
  };
}
/** Points every STEP m along a polyline: [x, z, length, ux, uz]. */
function walk(pts) {
  const S = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / STEP));
    if (L) for (let j = 0; j < n; j++) S.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, L / n, (b[0] - a[0]) / L, (b[1] - a[1]) / L]);
  }
  return S;
}

/** Compare a baked map ({ name, data } from cityMap) with OpenStreetMap. */
export async function compareWithOsm({ name, data: c }, { refresh = false } = {}) {
  const B = c.bounds;
  configure({ lat: c.center.lat, lon: c.center.lon, box: [B.minX, B.minZ, B.maxX, B.maxZ], cache: outDir('osm-cache'), refresh, ua: 'web-engine-map-check/1.0' });
  const job = roadsJob(), res = await overpass(`${name}-${job[0]}`, job[1]);
  if (!res) throw new Error('no Overpass mirror answered');
  const R = 6378137, DEG = Math.PI / 180, COS = Math.cos(c.center.lat * DEG);
  const proj = (g) => [(g.lon - c.center.lon) * DEG * R * COS, -(g.lat - c.center.lat) * DEG * R];
  const nearest = segmentIndex(c.roads.filter((r) => !NOT_DRIVEN.has(r.c) && r.p).map((r) => [r.p, c.roads.indexOf(r)]));
  const C = c.charted && ringRegion(c.charted); // a v2 map: inside its charted outline
  const inside = (x, z) => (C ? C.inside(x, z) && C.edges.dist(x, z, MARGIN) > MARGIN : x >= B.minX + MARGIN && x <= B.maxX - MARGIN && z >= B.minZ + MARGIN && z <= B.maxZ - MARGIN);
  const rd = (q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10];
  const left = [], squeezed = [], street = [], total = {};
  for (const wy of res.elements) {
    const t = wy.tags || {}, cls = t.highway;
    if (wy.type !== 'way' || !CLS.test(cls || '') || t.area === 'yes' || !wy.geometry) continue;
    const S = walk(wy.geometry.map(proj));
    const lanes = parseInt(t.lanes, 10) || 0;
    const notExpressway = cls === 'trunk' && !/Lower/.test(t.name || '') && t.oneway === 'yes' && t.expressway !== 'yes' && t.motorroad !== 'yes';
    const runs = []; let run = [], sq = 0, exw = 0; const sqBy = new Map();
    for (const [x, z, dl, ux, uz] of S) {
      if (!inside(x, z)) { if (run.length) runs.push(run); run = []; continue; }
      total[cls] = (total[cls] || 0) + dl;
      const [d, i] = nearest(x, z, ux, uz);
      if (d > TOL) { run.push([x, z, dl]); continue; }
      if (run.length) runs.push(run); run = [];
      const br = c.roads[i];
      if (notExpressway && br.c === 'trunk' && br.o && br.ex) exw += dl;
      if (lanes && br.l && br.l < lanes && br.w && br.w < lanes * 3) { sq += dl; sqBy.set(i, (sqBy.get(i) || 0) + dl); }
    }
    if (run.length) runs.push(run);
    const why = ['yes', 'building_passage'].includes(t.tunnel) ? 'tunnel' : t.covered === 'yes' ? 'covered' : +(t.layer || 0) < 0 ? 'below ground' : ['private', 'no'].includes(t.access) ? 'private' : 'other';
    const ins = S.filter((q) => inside(q[0], q[1])).map(rd), mid = (p) => p[Math.floor(p.length / 2)].slice(0, 2).map(Math.round);
    for (const rn of runs) {
      const L = rn.reduce((s, q) => s + q[2], 0);
      if (L >= 8) left.push({ cls, name: t.name || '', L: Math.round(L), why, lanes: t.lanes, at: mid(rn), p: rn.map(rd), id: wy.id });
    }
    if (exw >= 8) street.push({ cls, name: t.name || '', L: Math.round(exw), at: mid(ins), p: ins, id: wy.id });
    if (sq >= 8) { const br = c.roads[[...sqBy].sort((a, b) => b[1] - a[1])[0][0]]; squeezed.push({ cls, name: t.name || '', L: Math.round(sq), lanes, built: `${br.l} lane(s), ${br.w} m`, at: mid(ins), p: ins, id: wy.id }); }
  }
  // the other way round: a freeway piece of ours (motorway, trunk and their ramps) with no real road of any kind under
  // it, 25 m or more (the phantom freeway across downtown Atlanta: the Connector's pieces shifted twice)
  const real = segmentIndex(res.elements.filter((w) => w.type === 'way' && w.geometry).map((w) => [w.geometry.map(proj), w.id])), extra = [];
  for (const r of c.roads) {
    if (!/^(motorway|trunk)/.test(r.c) || !r.p) continue;
    let run = [];
    const end = () => { const L = run.reduce((q, v) => q + v[2], 0); if (L >= 25) extra.push({ cls: r.c, name: r.n || '', L: Math.round(L), at: run[run.length >> 1].slice(0, 2).map(Math.round), p: run.map(rd) }); run = []; };
    for (const q of walk(r.p)) { if (inside(q[0], q[1]) && real(q[0], q[1], q[3], q[4])[0] > 2 * TOL) run.push(q); else end(); }
    end();
  }
  // a way the city's designed map drops (samples/<page>/map-edits.json, rule 0): its piece lies along the dropped way's
  // two ends (the edits name a way by its class and ends), within 30 m of the line between them
  const dropped = mapEdits(name).flatMap((e) => e.steps.filter((s) => s[0] === 'drop').flatMap((s) => s.slice(1)))
    .map((w) => w.split(' ')[1].split('>').map((q) => q.split(',').map(Number)));
  const onPurpose = LEFT_OUT_ON_PURPOSE[name] || (() => false);
  for (const l of left) l.kind = onPurpose(l) ? 'on purpose' : dropped.some(([a, b]) => segDist(l.at[0], l.at[1], a, b) < 30) ? 'designed' : 'missing';
  const sum = (a) => a.reduce((s, q) => s + q.L, 0);
  const totals = { cut: sum(left.filter((l) => l.kind === 'missing')), onPurpose: sum(left.filter((l) => l.kind === 'on purpose')), designed: sum(left.filter((l) => l.kind === 'designed')), narrowed: sum(squeezed), expressway: sum(street), extra: sum(extra) };
  const lines = [
    ...left.filter((l) => l.L >= 12).map((l) => ({ p: l.p, w: Math.max(7, (parseInt(l.lanes, 10) || 2) * (LANE[l.cls] || 3.4)), color: { missing: '#e0102a', 'on purpose': '#3f6fd1', designed: '#8a8a8a' }[l.kind] })),
    ...squeezed.map((q) => ({ p: q.p, w: Math.max(8, q.lanes * (LANE[q.cls] || 3.4)), color: '#c218c9', op: 0.6 })),
    ...street.map((q) => ({ p: q.p, w: 12, color: '#0a8f8f', op: 0.7 })),
    ...extra.map((q) => ({ p: q.p, w: 14, color: '#111', op: 0.6 })),
  ];
  const legend = [['#e0102a', 'real road our map cut or left out', 0.9], ['#3f6fd1', 'left out on purpose (lower level, tunnel)', 0.9], ['#8a8a8a', 'dropped by the city\'s map edits', 0.9],
    ['#c218c9', 'built narrower than the real lanes', 0.6], ['#0a8f8f', 'city street built as an expressway', 0.7], ['#111', 'our freeway where the real map has no road', 0.6], ['#e8743b', 'freeway as built', 1], ['#f2a65a', 'ramps as built', 1]];
  return { total, left, squeezed, street, extra, totals, overlay: { lines, marks: [], legend } };
}

/** The report's lines. */
export function report(name, r) {
  const o = [`== ${name}: real roads in the box by class (m): ${Object.entries(r.total).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}`];
  const agg = {};
  for (const l of r.left) { const k = `${l.cls.padEnd(15)} ${l.why}${l.kind === 'missing' ? '' : ` (${l.kind})`}`; agg[k] = (agg[k] || 0) + l.L; }
  o.push('-- left out of our map (m), by class and reason', ...Object.entries(agg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `   ${String(v).padStart(6)}  ${k}`));
  o.push('-- left out, pieces of 25 m or more (not the edits\' drops)', ...r.left.filter((l) => l.L >= 25 && l.kind !== 'designed').sort((a, b) => b.L - a.L).map((l) => `   ${String(l.L).padStart(5)} m  ${l.cls.padEnd(14)} ${l.why.padEnd(12)} ${(l.name || '').slice(0, 34).padEnd(34)} at ${l.at}${l.kind === 'missing' ? '' : `  (${l.kind})`}`));
  o.push('-- narrowed below the real lane count', ...r.squeezed.sort((a, b) => b.L - a.L).map((q) => `   ${String(q.L).padStart(5)} m  ${q.cls.padEnd(14)} real lanes ${q.lanes}, built ${q.built}  ${q.name.slice(0, 34)} at ${q.at}`));
  o.push('-- one-way main streets built as an expressway', ...r.street.map((q) => `   ${String(q.L).padStart(5)} m  ${q.name} at ${q.at}`));
  o.push('-- our freeway pieces with no real road under them (25 m or more)', ...r.extra.map((q) => `   ${String(q.L).padStart(5)} m  ${q.cls.padEnd(14)} ${q.name} at ${q.at}`));
  const t = r.totals;
  o.push(`-- totals (m): cut or left out ${t.cut} | left out on purpose ${t.onPurpose} | dropped by the map edits ${t.designed} | narrowed ${t.narrowed} | street as expressway ${t.expressway} | freeway with no real road ${t.extra}`);
  return o.join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), m = cityMap(a._[0]);
  const r = await compareWithOsm(m, { refresh: !!a.refresh });
  console.log(report(m.name, r));
  const json = a.json || path.join(outDir('map-vs-osm'), `${m.name}.json`);
  fs.writeFileSync(json, JSON.stringify({ totals: r.totals, left: r.left, squeezed: r.squeezed, street: r.street, extra: r.extra, overlay: r.overlay }));
  console.log(`findings and overlay: ${json}`);
  if (a.png) { const { svg, w, h } = drawMap(m.data, { px: 2400, overlay: r.overlay, title: `${m.name}: our map against OpenStreetMap` }); await saveSvg(svg, a.png, w, h); console.log(`wrote ${a.png}`); }
}
