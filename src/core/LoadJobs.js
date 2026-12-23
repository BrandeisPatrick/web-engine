// Load work that runs off the main thread (Web Workers) while the load goes on, and that the first frame needs: a
// module that starts such work registers its promise; Engine.warmUp() waits for every registered job before it
// compiles and draws, so the world is complete under the loading screen however late a job comes back.
//   loadJob(promise)      register (returns the promise); a job that rejects is logged and dropped
//   loadJobsSettled()     resolves once no job is pending (jobs registered meanwhile included)
// And work of the main thread's own that play needs done and the first frame does not:
//   lateJob(fn)           fn() runs once, under the loading screen still: while the driver links the warm-up's programs or
//                         the GPU works off its frames (Engine.warmUp, which waits for both anyway), or as the loop starts
//                         where there was no warm-up. A long job works in steps: fn returns true while it has more to do
//   runLateJobs(busy)     the engine's: those registered so far, step by step while busy() (all of them without it)
//   spareJob(fn)          a lateJob in small steps (a few ms each) that the game does not wait for: while there is nothing
//                         else to do under the loading screen, then a few ms a frame behind the start card and in play
//                         (runSpareJobs, Engine's loop). It hands back the big arrays it is done with (releaseArray): the
//                         load's garbage is cleared before it runs (clearGarbage.js), and a collection in play is a long frame
const jobs = new Set(), late = [], spare = [];

/**
 * @template T
 * @param {Promise<T>} p
 * @returns {Promise<T>}
 */
export function loadJob(p) {
  jobs.add(p);
  p.catch((e) => console.warn('[engine] a load job failed', e)).finally(() => jobs.delete(p));
  return p;
}

/** @returns {Promise<void>} */
export async function loadJobsSettled() {
  while (jobs.size) await Promise.allSettled([...jobs]);
}

/** @param {() => (void | boolean)} fn  true: call it again, there is more to do */
export function lateJob(fn) { late.push(fn); }

/** @param {() => (void | boolean)} fn  true: call it again, there is more to do */
export function spareJob(fn) { spare.push(fn); }

const step = (list) => {
  const fn = list[0]; let more = false;
  try { more = fn() === true; } catch (e) { console.warn('[engine] a late or spare job failed', e); }
  if (!more) list.shift();
};

/** @param {() => boolean} [busy]  asked before every step: false leaves the rest for the next call. With it, the spare jobs too */
export function runLateJobs(busy) {
  while (late.length && (!busy || busy())) step(late);
  while (busy && spare.length && busy()) step(spare);
}

/** Steps of the spare jobs until `ms` have gone by (at least one, if there is any). @returns {number} the ms they took, 0 for none */
export function runSpareJobs(ms) {
  if (!spare.length) return 0;
  const t = performance.now(); let took = 0;
  do step(spare); while ((took = performance.now() - t) < ms && spare.length);
  return took;
}
