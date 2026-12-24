// A phone's part of the metro map: all its roads, and the lots of the squares its area touches (tools/regions.mjs
// cuts them, vite.config.js serves them). A computer reads metro.json.gz and lots.json.gz whole.
import { fetchCityData } from '../../shared/city-data.js';
import { findPlace } from './routes.js';

/** What stands in the squares; everything else of the map is in roads.json. */
export const LISTS = ['plots', 'infill', 'edgeLots', 'shopfronts', 'vergeBeds'];
/** Side of a square, metres. */
export const LOTS = 1024;
export const lotKey = (x, z) => `${Math.floor(x / LOTS)}_${Math.floor(z / LOTS)}`;

/**
 * The shipped map is two files: metro.json.gz, and lots.json.gz with the mapped lots and those of the streets between the
 * corridors (tools/atlanta-metro/grow.py; `old`: how many invented lots were there before it).
 */
export function splitLots({ old, ...metro }) {
  const { plots, infill } = metro;
  return { metro: { ...metro, plots: [], infill: infill.slice(0, old) }, lots: { v: 1, source: metro.source, plots, infill: infill.slice(old) } };
}
export function joinLots(metro, lots) {
  metro.plots = lots.plots;
  metro.infill = metro.infill.concat(lots.infill);
  return metro;
}

/** The squares of `keys` that a box touches. */
export const touching = (keys, b) => keys.filter(key => {
  const [i, j] = key.split('_').map(Number);
  return (i + 1) * LOTS > b.minX && i * LOTS < b.maxX && (j + 1) * LOTS > b.minZ && j * LOTS < b.maxZ;
});

/** Where a drive starts, before any map has come: { x, z, heading }. */
export function startOf(roads, { resume, id, spawn }) {
  if (resume) return { x: resume.x, z: resume.z, heading: resume.heading };
  const p = findPlace(roads.places, id) || findPlace(roads.starts, id) || findPlace(roads.entries || [], id);
  return p ? { x: p.p[0], z: p.p[1], heading: p.h } : spawn;
}

/** The metro map with the lots round the start only: what addCorridors reads. `fit`: the box a place's area takes. */
export async function nearMetro(base, { at, fit, load = fetchCityData }) {
  const roads = await load(`${base}roads.json.gz`), box = fit(at(roads), roads);
  const cells = await Promise.all(touching(roads.lots, box).map(key => load(`${base}${key}.json.gz`)));
  for (const list of LISTS) roads[list] = cells.flatMap(c => c[list]);
  return roads;
}
