// The Miami building tiles off the main thread (buildings.js startJobs): buildTiles, the same code the main thread
// falls back to, on the same data (the world's ground from world.groundData()), so the geometry is byte-identical.
//   in : { lite, bounds, t0: [[building, ...], ...], t1: [...], kit: { index } | null, ground }
//   out: buildTiles' result with every GeoBuf packed (buffers transferred) | { error }
import { buildTiles, packTiles } from './building-geometry.js';

self.onmessage = (e) => {
  try {
    const { out, transfer } = packTiles(buildTiles(e.data));
    self.postMessage(out, transfer);
  } catch (err) {
    self.postMessage({ error: String((err && err.stack) || err) });
  }
};
