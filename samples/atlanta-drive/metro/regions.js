// A phone's part of the metro map: all its roads, and the lots of the squares its area touches (tools/regions.mjs
// cuts them, vite.config.js serves them). A computer reads metro.json.gz and lots.json.gz whole.
import { fetchCityData } from '../../shared/city-data.js';
import { findPlace } from './routes.js';

/** What stands in the squares; everything else of the map is in roads.json. */
export const LISTS = ['plots', 'infill', 'edgeLots', 'shopfronts', 'vergeBeds'];
/** Outlines, in every square they reach into. */
export const RINGS = ['parks', 'water', 'works'];
/** Side of a square, metres. */
export const LOTS = 1024;
export const lotKey = (x, z) => `${Math.floor(x / LOTS)}_${Math.floor(z / LOTS)}`;

/**
 * The shipped map is two files: metro.json.gz, and lots.json.gz with the mapped lots and those of the streets that
 * tools/atlanta-metro/grow.py added (`old`, `oldEdge`: how many invented lots were there before it).
 */
export function splitLots({ old, oldEdge, ...metro }) {
  const { plots, infill, edgeLots } = metro;
  return { metro: { ...metro, plots: [], infill: infill.slice(0, old), edgeLots: edgeLots.slice(0, oldEdge) },
    lots: { v: 1, source: metro.source, plots, infill: infill.slice(old), edgeLots: edgeLots.slice(oldEdge) } };
}
export function joinLots(metro, lots) {
  metro.plots = lots.plots;
  for (const list of ['infill', 'edgeLots']) metro[list] = metro[list].concat(lots[list] || []);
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
  for (const list of RINGS) {
    const seen = new Set();
    roads[list] = cells.flatMap(c => c[list] || []).filter(r => { const k = r.p[0].join() + r.p.length; return !seen.has(k) && seen.add(k); });
  }
  return roads;
}
