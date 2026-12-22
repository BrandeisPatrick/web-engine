// Load work that runs off the main thread (Web Workers) while the load goes on, and that the first frame needs: a
// module that starts such work registers its promise; Engine.warmUp() waits for every registered job before it
// compiles and draws, so the world is complete under the loading screen however late a job comes back.
//   loadJob(promise)      register (returns the promise); a job that rejects is logged and dropped
//   loadJobsSettled()     resolves once no job is pending (jobs registered meanwhile included)
// And work of the main thread's own that play needs done and the first frame does not:
//   lateJob(fn)           fn() runs once, under the loading screen still: while the GPU works off the warm-up's frames
//                         (Engine.warmUp, which waits for it anyway), or as the loop starts where there was no warm-up
//   runLateJobs()         the engine's: those registered so far
const jobs = new Set(), late = [];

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

/** @param {() => void} fn */
export function lateJob(fn) { late.push(fn); }

export function runLateJobs() {
  for (const fn of late.splice(0)) try { fn(); } catch (e) { console.warn('[engine] a late job failed', e); }
}
