// The work of MapWorld's load that needs no scene (module worker; core/WorkerPool.js), in the thread's own copy of the
// module that does it in the page without workers:
//   paint   { name }                      render/painters.js paint: a procedural texture's texels
//   split   { src, o }                    tileSplit.js splitTiles: a merged mesh in tiles
//   ground  Verge.js landUse              BareGround.js bareGround: the ground beside the roads
//   pave    RoadPaving.js buildAhead's    RoadPaving.js pave: a drawn tile of road, what lies under it cut away
// out: 'ready' once loaded; then per message { job, ... } the job's result, its arrays transferred, or { error }
import { paint } from '../render/painters.js';
import { splitTiles } from './tileSplit.js';
import { bareGround } from './BareGround.js';
import { pave } from './RoadPaving.js';
import { buffersOf } from '../core/arrays.js';

const JOBS = { paint, split: ({ src, o }) => splitTiles(src, o) || { tiles: [] }, ground: bareGround, pave };

self.onmessage = ({ data: { job, ...input } }) => {
  try {
    const out = JOBS[job](input);
    self.postMessage(out, buffersOf(out));
  } catch (e) {
    self.postMessage({ error: String((e && e.message) || e) });
  }
};
self.postMessage('ready');
