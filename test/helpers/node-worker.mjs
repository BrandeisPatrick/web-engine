// Web Workers for a Node suite: module workers run on worker_threads with the few things the load's workers use of one
// (self.onmessage / postMessage inside; onmessage, onerror, postMessage with transfers and terminate outside). So the
// jobs cross a real thread boundary, copied and transferred as in a browser.
//   const used = webWorkers((url) => /load\.worker/.test(url));   globalThis.Worker for these; `new` throws for others
//   used.messages: the messages sent so far; used.stop(): takes globalThis.Worker away again
import { Worker as Thread } from 'node:worker_threads';

// (the parent's port is read only once the module is in: what was posted before waits there)
const BOOT = `const { parentPort, workerData } = require('node:worker_threads');
globalThis.self = globalThis; globalThis.postMessage = (m, transfer) => parentPort.postMessage(m, transfer);
import(workerData).then(() => parentPort.on('message', (data) => globalThis.onmessage({ data })));`;

/** @param {(url: string) => boolean} which */
export function webWorkers(which = () => true) {
  const before = globalThis.Worker, used = { messages: [], stop() { globalThis.Worker = before; if (!before) delete globalThis.Worker; } };
  globalThis.Worker = class {
    constructor(url) {
      if (!which(String(url))) throw new Error(`no worker for ${url}`);
      this.thread = new Thread(BOOT, { eval: true, workerData: String(url), execArgv: [] });
      this.thread.on('message', (data) => this.onmessage && this.onmessage({ data }));
      this.thread.on('error', (e) => this.onerror && this.onerror({ message: String(e), preventDefault() {} }));
    }
    postMessage(data, transfer) { used.messages.push(data); this.thread.postMessage(data, transfer); }
    terminate() { this.thread.terminate(); }
  };
  return used;
}
