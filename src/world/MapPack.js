// A map file's long lists of numbers stored by column, as whole-number steps from row to row: the same values, a third
// fewer bytes once gzipped (neighbouring rows are neighbours on the map, so the steps are small and repeat).
//
//   packMap(map)    -> the map with `pack`: its number tables ([[x, z, w, ...], ...]) and its roads' points moved there
//   unpackMap(map)  -> the map as it was, equal value for value; a map without `pack` comes back as it is
//
// Written by tools/pack-map.mjs, read wherever the file is (samples/shared/city-data.js for the page). Only what comes
// back exactly is packed: a column holds decimals up to 3 places, a table has rows of one length.

const SCALES = [1, 10, 100, 1000];

/** The smallest scale at which every value is a whole number and comes back from it exactly, or 0. */
function scaleOf(values) {
  let i = 0;
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isFinite(v) || Object.is(v, -0)) return 0;
    while (i < SCALES.length && Math.round(v * SCALES[i]) / SCALES[i] !== v) i++;
    if (i === SCALES.length) return 0;
  }
  return SCALES[i];
}

const steps = (values, scale) => { let last = 0; return values.map((v) => { const n = Math.round(v * scale), d = n - last; last = n; return d; }); };
/** The variety of a list, as a stand-in for how it compresses: steps are kept only where they are the plainer list. */
const variety = (list) => new Set(list).size;

function packTable(rows) {
  const width = rows[0].length;
  if (!rows.every((r) => Array.isArray(r) && r.length === width)) return null;
  const table = { n: rows.length, scale: [], step: [], cols: [] };
  for (let c = 0; c < width; c++) {
    const values = rows.map((r) => r[c]), scale = scaleOf(values);
    if (!scale) return null;
    const whole = values.map((v) => Math.round(v * scale)), step = steps(values, scale), use = variety(step) < variety(whole);
    table.scale.push(scale); table.step.push(use ? 1 : 0); table.cols.push(use ? step : whole);
  }
  return table;
}

function unpackTable({ n, scale, step, cols }) {
  const width = cols.length, rows = new Array(n), last = new Array(width).fill(0);
  for (let i = 0; i < n; i++) {
    const row = new Array(width);
    for (let c = 0; c < width; c++) { const v = step[c] ? (last[c] += cols[c][i]) : cols[c][i]; row[c] = v / scale[c]; }
    rows[i] = row;
  }
  return rows;
}

/** @param {object} map a map file's object  @param {{ min?: number }} [o] the shortest table worth packing (rows) */
export function packMap(map, { min = 64 } = {}) {
  if (map.pack) return map;
  const out = {}, pack = { v: 1, tables: {} };
  for (const [key, value] of Object.entries(map)) {
    const table = Array.isArray(value) && value.length >= min && Array.isArray(value[0]) && value[0].length && !Array.isArray(value[0][0]) ? packTable(value) : null;
    out[key] = table ? null : value; // null: the key keeps its place in the file
    if (table) pack.tables[key] = table;
  }
  const roads = map.roads, flat = roads && roads.every((r) => Array.isArray(r.p) && r.p.every((p) => p.length === 2)) ? roads.flatMap((r) => r.p.flat()) : [];
  const scale = flat.length ? scaleOf(flat) : 0;
  if (scale) {
    let x = 0, z = 0; const d = [];
    for (const r of roads) for (const p of r.p) { const a = Math.round(p[0] * scale), b = Math.round(p[1] * scale); d.push(a - x, b - z); x = a; z = b; }
    pack.points = { scale, n: roads.map((r) => r.p.length), d };
    out.roads = roads.map((r) => ({ ...r, p: 0 })); // 0: the point list keeps its place among the road's fields
  }
  return { ...out, pack };
}

/** @param {object} map as read from the file; its packed parts are put back in place */
export function unpackMap(map) {
  const pack = map && map.pack;
  if (!pack) return map;
  if (pack.v !== 1) throw new Error(`unpackMap: pack version ${pack.v}; this engine reads version 1`);
  for (const key in pack.tables) map[key] = unpackTable(pack.tables[key]);
  if (pack.points) {
    const { scale, n, d } = pack.points; let k = 0, x = 0, z = 0;
    map.roads.forEach((r, i) => {
      const p = new Array(n[i]);
      for (let j = 0; j < n[i]; j++) { x += d[k++]; z += d[k++]; p[j] = [x / scale, z / scale]; }
      r.p = p;
    });
  }
  delete map.pack;
  return map;
}
