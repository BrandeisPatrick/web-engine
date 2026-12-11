// The ground between the roads against OpenStreetMap: what our map leaves as bare ground (no road, sidewalk, path,
// building, park, square, car park, water or track: the verge paints it, standard sections 6 and 8), and what the real map
// says stands there. Both maps are rasterised at 2 m over the map's box: ours as the game builds it (roads at their paved
// width with sidewalks and their frontage to a building, roadStyle), the real one from every area that covers ground
// above ground (buildings, land use, leisure, parking, squares and pedestrian areas, water, railway land; Overpass
// through tools/bake-map.mjs, cached). Reports the bare share and, for the bare ground, the real reading by kind and by
// land-use tag, what our map's own land use (`uses`) makes of it, then
// the largest bare patches with what covers them in the real city, and the real buildings we lack. With --png it draws our map with the bare ground coloured by that reading (draw-map.mjs). From the
// owner's "the map is not suitable for a game": downtown blocks of dry grass where the real city has car parks and plazas.
//   node tools/checks/ground-vs-osm.mjs <city | city.json> [--png=out.png] [--box=x0,z0,x1,z1] [--px=2400] [--refresh]
import { configure, overpass, groundJob, elementPolygons } from '../bake-map.mjs';
import { isMain } from '../cli.mjs';
import { roadStyle } from '../../src/world/RoadNetwork.js';
import { drawMap } from './draw-map.mjs';
import { cityMap, outDir, parseArgs, pngDataUrl, saveSvg } from './lib.mjs';

const CELL = 2;
/** The real map's reading of a spot, lowest first (a later kind wins where two overlap), with its colour in the picture. */
export const KINDS = [
  ['none', 'nothing mapped', [255, 255, 255, 0]],
  ['zone', 'land use with no surface (commercial, residential, school grounds ...)', [232, 170, 60, 150]],
  ['construction', 'construction site or vacant lot', [150, 95, 40, 190]],
  ['green', 'grass, park, garden, pitch', [40, 150, 40, 190]],
  ['parking', 'car park', [70, 70, 80, 200]],
  ['paved', 'plaza, square, pedestrian area', [230, 200, 40, 220]],
  ['rail', 'railway land, platform', [120, 60, 160, 200]],
  ['water', 'water', [40, 110, 220, 200]],
  ['building', 'building', [220, 20, 40, 220]],
];
const K = Object.fromEntries(KINDS.map(([k], i) => [k, i]));
const GREEN = /^(park|garden|playground|pitch|dog_park|common|grass|greenery|recreation_ground|village_green|forest|flowerbed|meadow|cemetery|wood|scrub|shrubbery|grassland|golf_course|nature_reserve|allotments|orchard|plant_nursery|heath)$/;

/** The real map's kind of an element's area, or null (not ground cover; below ground). */
function kindOf(t) {
  if (t.location === 'underground' || parseFloat(t.layer) < 0 || /^(yes|building)$/.test(t.tunnel || '')) return null;
  if ((t.building && t.building !== 'no') || t['building:part']) return 'building';
  if (t.natural === 'water' || t.waterway === 'riverbank' || /^(reservoir|basin)$/.test(t.landuse || '') || t.leisure === 'swimming_pool' || t.amenity === 'fountain') return 'water';
  if (t.railway === 'platform' || t.public_transport === 'platform' || t.landuse === 'railway') return 'rail';
  if (t['area:highway'] || t.place === 'square' || t.leisure === 'plaza' || (t.highway === 'pedestrian' && t.area !== 'no') || (t.highway && t.area === 'yes')) return 'paved';
  if (t.amenity === 'parking' && !/^(underground|multi-storey)$/.test(t.parking || '')) return 'parking';
  if (GREEN.test(t.leisure || '') || GREEN.test(t.landuse || '') || GREEN.test(t.natural || '')) return 'green';
  if (/^(construction|brownfield|greenfield)$/.test(t.landuse || '')) return 'construction';
  if (t.landuse || t.amenity || t.leisure) return 'zone';
  return null;
}

/** A zone's tag for the report: its land use, else its amenity or leisure. */
const landTag = (t) => (t.landuse ? `landuse=${t.landuse}` : t.amenity ? `amenity=${t.amenity}` : t.leisure ? `leisure=${t.leisure}` : 'other');
const ringArea = (r) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** A raster over box [x0, z0, x1, z1] at CELL m: fill rings (even-odd with holes) and stroke polylines with a value. */
function raster(box, Type = Uint8Array) {
  const [x0, z0, x1, z1] = box, w = Math.ceil((x1 - x0) / CELL), h = Math.ceil((z1 - z0) / CELL), a = new Type(w * h);
  const fill = (rings, v) => {
    let zmin = Infinity, zmax = -Infinity;
    for (const r of rings) for (const p of r) { zmin = Math.min(zmin, p[1]); zmax = Math.max(zmax, p[1]); }
    for (let j = Math.max(0, Math.floor((zmin - z0) / CELL)); j < Math.min(h, Math.ceil((zmax - z0) / CELL)); j++) {
      const z = z0 + (j + 0.5) * CELL, xs = [];
      for (const r of rings) for (let i = 0, n = r.length; i < n; i++) {
        const p = r[i], q = r[(i + 1) % n];
        if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + ((z - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
      }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let i = Math.max(0, Math.ceil((xs[k] - x0) / CELL - 0.5)); i < Math.min(w, Math.ceil((xs[k + 1] - x0) / CELL - 0.5)); i++) a[j * w + i] = v;
    }
  };
  const stroke = (pts, hw, v) => {
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - x0) / CELL)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + hw - x0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - z0) / CELL)), j1 = Math.min(h - 1, Math.floor((Math.max(az, bz) + hw - z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) <= hw) a[j * w + i] = v;
      }
    }
  };
  return { a, w, h, fill, stroke };
}

/** Our map's covered ground (1) and bare ground (0) as the game builds it. */
function ourGround(d, box) {
  const R = raster(box), Bd = raster(box);
  for (const o of d.buildings || []) if (o.p) Bd.fill([o.p, ...(o.hl || [])], 1);
  for (const L of ['parks', 'parking', 'plazas', 'water', 'buildings']) for (const o of d[L] || []) if (o.p) R.fill([o.p, ...(o.hl || [])], 1);
  for (const r of d.rail || []) if (r.p) R.stroke(r.p, 2, 1);
  for (const r of d.roads) { if (!r.p || r.p.length < 2) continue; const st = roadStyle(r); R.stroke(r.p, st.hw + (r.b ? 0 : st.sidewalk || 0), 1); }
  // a sidewalk's frontage (RoadNetwork.frontage): paved out to a building up to 7 m behind it, or to 0.9 m short of
  // a road, park or water
  const cell = (Q, x, z) => { const i = Math.floor((x - box[0]) / CELL), j = Math.floor((z - box[1]) / CELL); return i >= 0 && j >= 0 && i < Q.w && j < Q.h ? j * Q.w + i : -1; };
  const front = [];
  for (const r of d.roads) {
    const st = r.p && r.p.length > 1 && !r.b ? roadStyle(r) : null;
    if (!st || !st.sidewalk) continue;
    const d0 = st.hw + st.sidewalk;
    for (let k = 0; k + 1 < r.p.length; k++) {
      const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1], L = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t <= L; t += 1) for (const sd of [1, -1]) {
        const x = ax + ((bx - ax) * t) / L, z = az + ((bz - az) * t) / L, nx = (-(bz - az) / L) * sd, nz = ((bx - ax) / L) * sd;
        for (let e = d0 + 0.5; e <= d0 + 7.01; e += 0.5) {
          const c = cell(R, x + nx * e, z + nz * e), end = c < 0 ? 0 : Bd.a[c] ? e : R.a[c] ? e - 0.9 : 0;
          if (end) { if (end > d0) front.push([x, z, nx, nz, d0, end]); break; }
        }
      }
    }
  }
  for (const [x, z, nx, nz, a, b] of front) for (let e = a; e <= b; e += 1) { const c = cell(R, x + nx * e, z + nz * e); if (c >= 0) R.a[c] = 1; }
  return R;
}

/** Compare our map's bare ground with what the real map covers it with. */
export async function compareGround({ name, data: d }, { box, refresh = false } = {}) {
  const B = d.bounds;
  box = box || [B.minX, B.minZ, B.maxX, B.maxZ];
  configure({ lat: d.center.lat, lon: d.center.lon, box: [B.minX, B.minZ, B.maxX, B.maxZ], cache: outDir('osm-cache'), refresh, ua: 'web-engine-map-check/1.0' });
  const job = groundJob(), res = await overpass(`${name}-${job[0]}`, job[1]);
  if (!res) throw new Error('no Overpass mirror answered');
  const ours = ourGround(d, box), real = raster(box), lists = KINDS.map(() => []);
  for (const e of res.elements) { const k = e.tags && kindOf(e.tags); if (k) for (const poly of elementPolygons(e)) lists[K[k]].push([poly.outer, ...poly.holes, e]); }
  lists.forEach((L, v) => { for (const rings of L) real.fill(rings.slice(0, -1), v); });
  const { w, h } = ours, ha = (n) => Math.round((n * CELL * CELL) / 1000) / 10, by = new Array(KINDS.length).fill(0);
  // the real buildings that stand on our bare ground (more than half their footprint), 100 m2 or more
  const ids = raster(box, Uint32Array), BL = lists[K.building], n = new Uint32Array(BL.length + 1), b = new Uint32Array(BL.length + 1), cx = new Float64Array(BL.length + 1), cz = new Float64Array(BL.length + 1);
  BL.forEach((rings, i) => ids.fill(rings.slice(0, -1), i + 1));
  for (let i = 0; i < w * h; i++) { const k = ids.a[i]; if (!k) continue; n[k]++; if (!ours.a[i]) { b[k]++; cx[k] += i % w; cz[k] += Math.floor(i / w); } }
  const lacks = [];
  BL.forEach((rings, i) => { const k = i + 1, e = rings[rings.length - 1]; if (b[k] * CELL * CELL >= 100 && b[k] > n[k] / 2) lacks.push({ m2: n[k] * CELL * CELL, at: [Math.round(box[0] + (cx[k] / b[k] + 0.5) * CELL), Math.round(box[1] + (cz[k] / b[k] + 0.5) * CELL)], id: `${e.type} ${e.id}`, t: e.tags }); });
  lacks.sort((p, q) => q.m2 - p.m2);
  let bare = 0;
  for (let i = 0; i < w * h; i++) if (!ours.a[i]) { bare++; by[real.a[i]]++; }
  // the land use under the bare ground, by its tag (the zones and the construction sites, smallest area on top)
  const Z = [...lists[K.zone], ...lists[K.construction]].map((rings) => ({ rings, m2: Math.abs(ringArea(rings[0])) })).sort((p, q) => q.m2 - p.m2);
  const zid = raster(box, Uint32Array), tagged = {};
  Z.forEach((z, i) => zid.fill(z.rings.slice(0, -1), i + 1));
  for (let i = 0; i < w * h; i++) if (!ours.a[i] && zid.a[i]) { const t = Z[zid.a[i] - 1].rings.at(-1).tags, k = landTag(t); tagged[k] = (tagged[k] || 0) + 1; }
  // what our map's land use (its `uses`, standard section 8) makes of the bare ground: kind index + 1, 0 none
  const UK = ['yard', 'campus', 'grounds', 'works', 'site', 'vacant'], uk = raster(box), painted = new Array(UK.length + 1).fill(0);
  for (const u of d.uses || []) if (UK.includes(u.k)) uk.fill([u.p, ...(u.hl || [])], UK.indexOf(u.k) + 1);
  for (let i = 0; i < w * h; i++) if (!ours.a[i]) painted[uk.a[i]]++;
  // the bare patches (4-connected), largest first, with their real kinds
  const seen = new Uint8Array(w * h), patches = [];
  for (let s = 0; s < w * h; s++) {
    if (ours.a[s] || seen[s]) continue;
    const st = [s], n = new Array(KINDS.length).fill(0); let cx = 0, cz = 0, c = 0; seen[s] = 1;
    while (st.length) {
      const i = st.pop(), x = i % w, z = (i - x) / w; c++; cx += x; cz += z; n[real.a[i]]++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, z > 0 ? i - w : -1, z < h - 1 ? i + w : -1]) if (j >= 0 && !ours.a[j] && !seen[j]) { seen[j] = 1; st.push(j); }
    }
    if (c * CELL * CELL >= 400) patches.push({ m2: c * CELL * CELL, at: [Math.round(box[0] + (cx / c + 0.5) * CELL), Math.round(box[1] + (cz / c + 0.5) * CELL)], kinds: n });
  }
  patches.sort((p, q) => q.m2 - p.m2);
  // the picture: bare ground in the real kind's colour
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) if (!ours.a[i]) px.set(KINDS[real.a[i]][2], i * 4);
  return { box, cells: w * h, bare, by, tagged, painted: d.uses ? Object.fromEntries(['unmapped', ...UK].map((k, i) => [k, painted[i]])) : null, patches, lacks, image: { href: pngDataUrl(w, h, px), box: [box[0], box[1], box[0] + w * CELL, box[1] + h * CELL] }, ha };
}

/** The report's lines. */
export function report(name, r) {
  const pc = (n) => `${((100 * n) / r.cells).toFixed(1)} %`;
  const o = [`== ${name}: bare ground (no road, sidewalk, path, building, park, square, car park, water or track) ${r.ha(r.bare)} ha, ${pc(r.bare)} of the box`, '-- what the real map has there'];
  KINDS.forEach(([, label], i) => o.push(`   ${String(r.ha(r.by[i])).padStart(7)} ha  ${pc(r.by[i]).padStart(7)}  ${label}`));
  o.push('-- the land use under the bare ground, by tag');
  for (const [k, n] of Object.entries(r.tagged).sort((a, b) => b[1] - a[1]).slice(0, 15)) o.push(`   ${String(r.ha(n)).padStart(7)} ha  ${k}`);
  if (r.painted) {
    o.push('-- what our map\'s land use makes of it (standard section 8: yard, campus and grounds lawn with trees, works and site gravel, vacant rough grass and woods; unmapped: vacant past 30 m from a building, else the verge\'s lawn or concrete)');
    for (const [k, n] of Object.entries(r.painted)) o.push(`   ${String(r.ha(n)).padStart(7)} ha  ${pc(n).padStart(7)}  ${k}`);
  }
  o.push('-- the largest bare patches (bake frame), with what covers them in the real city');
  for (const p of r.patches.slice(0, 25)) {
    const top = p.kinds.map((n, i) => [n, i]).filter(([n]) => n * CELL * CELL >= 100).sort((a, b) => b[0] - a[0]).map(([n, i]) => `${KINDS[i][0]} ${Math.round((100 * n * CELL * CELL) / p.m2)} %`);
    o.push(`   ${String(Math.round(p.m2)).padStart(7)} m2 at ${p.at.join(',').padEnd(11)} ${top.join(', ')}`);
  }
  o.push('-- real buildings standing on our bare ground (more than half their footprint)');
  for (const l of r.lacks.slice(0, 25)) o.push(`   ${String(l.m2).padStart(6)} m2 at ${l.at.join(',').padEnd(11)} ${l.id.padEnd(20)} ${[l.t.building, l.t.name, l.t.height && `${l.t.height} m`, l.t.layer && `layer ${l.t.layer}`].filter(Boolean).join(', ')}`);
  return o.join('\n');
}

if (isMain(import.meta.url)) {
  const a = parseArgs(), m = cityMap(a._[0]);
  const box = a.box ? a.box.split(',').map(Number) : null, r = await compareGround(m, { box, refresh: !!a.refresh });
  console.log(report(m.name, r));
  if (a.png) {
    const legend = KINDS.slice(1).map(([, label, c]) => [`rgb(${c[0]},${c[1]},${c[2]})`, `bare here; real map: ${label}`, c[3] / 255]);
    const { svg, w, h } = drawMap(m.data, { box: r.box, px: +a.px || 2400, overlay: { image: r.image, legend }, title: `${m.name}: our bare ground, coloured by what the real map has there` });
    await saveSvg(svg, a.png, w, h);
    console.log(`wrote ${a.png}`);
  }
}
