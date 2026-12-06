// Load work that runs off the main thread (Web Workers) while the load goes on, and that the first frame needs: a
// module that starts such work registers its promise; Engine.warmUp() waits for every registered job before it
// compiles and draws, so the world is complete under the loading screen however late a job comes back.
// A `late` job is main-thread work cut into tasks that the first frame does not draw but play needs (Traffic's
// detailed car geometry): it runs in the load's waits (the workers above, the shader compile) and warmUp waits for
// it only after the compile, before its warm frames.
//   loadJob(promise, { late }) register (returns the promise); a job that rejects is logged and dropped
//   loadJobsSettled(late)      resolves once no job is pending (late: the late ones too; jobs registered meanwhile included)
const jobs = new Set(), lateJobs = new Set();

/**
 * @template T
 * @param {Promise<T>} p
 * @param {{ late?: boolean }} [o]
 * @returns {Promise<T>}
 */
export function loadJob(p, { late = false } = {}) {
  const set = late ? lateJobs : jobs;
  set.add(p);
  p.catch((e) => console.warn('[engine] a load job failed', e)).finally(() => set.delete(p));
  return p;
}

/** @param {boolean} [late] @returns {Promise<void>} */
export async function loadJobsSettled(late = false) {
  while (jobs.size || (late && lateJobs.size)) await Promise.allSettled([...jobs, ...(late ? lateJobs : [])]);
}
