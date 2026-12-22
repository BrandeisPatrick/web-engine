// A few Web Workers that share a queue of load jobs: each takes one message at a time and answers it with one.
//   const pool = workerPool(() => new Worker(new URL('./x.worker.js', import.meta.url), { type: 'module' }), 2);
//   if (pool) out = await pool.run(message, transfer);   null: no workers here (Node, the option off): do it in-thread
//   pool.close();                                        when the last job is in (or its caller gives up)
// A worker answers { error } for a job it cannot do. That, a worker that does not load, or no answer within `timeout` ms
// (a job's own as run's third argument) rejects every job still open: the caller does those in-thread (what it transferred is gone: it must be able to make
// its message again). Workers start with the first jobs, no more of them than there are jobs. With `ahead` all of them
// start now and `pool.ready` turns true once each has posted 'ready': a caller that gives away the only copy of its data
// asks first, and does the work in-thread while it is false.

/**
 * @param {() => Worker} create  (the literal new Worker(new URL(...)) form: Vite finds the worker by it)
 * @param {number} n  at most this many workers; 0: none
 * @param {{ timeout?: number, ahead?: boolean }} [o]
 */
export function workerPool(create, n, { timeout = 20000, ahead = false } = {}) {
  if (!(n > 0) || typeof Worker === 'undefined') return null;
  const workers = [], queue = [];
  let failed = null;
  const fail = (why) => {
    if (failed) return;
    failed = new Error(String(why || 'worker failed'));
    for (const w of workers) { clearTimeout(w.timer); w.worker.terminate(); w.job?.reject(failed); }
    for (const j of queue) j.reject(failed);
    workers.length = queue.length = 0;
  };
  const start = () => {
    const w = { worker: create(), job: null, timer: 0, up: false };
    w.worker.onmessage = ({ data }) => {
      if (failed) return;
      if (data === 'ready') { w.up = true; return; }
      if (data && data.error) { fail(data.error); return; }
      clearTimeout(w.timer);
      const { resolve } = w.job;
      w.job = null;
      resolve(data);
      next();
    };
    w.worker.onerror = (e) => { e.preventDefault?.(); fail(e.message || 'worker failed to load'); };
    w.worker.onmessageerror = () => fail('unreadable worker message');
    workers.push(w);
    return w;
  };
  const next = () => {
    while (queue.length && !failed) {
      const w = workers.find((q) => !q.job) || (workers.length < n ? start() : null);
      if (!w) return;
      w.job = queue.shift();
      w.timer = setTimeout(() => fail(`no answer within ${w.job.ms / 1000} s`), w.job.ms);
      w.worker.postMessage(w.job.msg, w.job.transfer);
    }
  };
  if (ahead) try { while (workers.length < n) start(); } catch (e) { fail(e && e.message); }
  return {
    get ready() { return !failed && workers.length > 0 && workers.every((w) => w.up); },
    /** @param {any} msg @param {Transferable[]} [transfer] @param {number} [ms] @returns {Promise<any>} */
    run: (msg, transfer = [], ms = timeout) => new Promise((resolve, reject) => {
      if (failed) { reject(failed); return; }
      queue.push({ msg, transfer, ms, resolve, reject });
      try { next(); } catch (e) { fail(e && e.message); } // (new Worker threw: a policy, file://)
    }),
    close: () => fail('closed'),
  };
}
