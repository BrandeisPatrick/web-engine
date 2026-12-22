// A pause in a long job so that the browser can do what waits (a picture, a worker's answer, the loading bar):
//   await nextTask();
// setTimeout(0) is held to 4 ms once a few follow each other: a load that pauses some hundred times waited a quarter
// of a second for nothing. A message to itself comes right after what is queued already.
const waiting = [];
let port = null;

/** @returns {Promise<void>} */
export const nextTask = () => new Promise((done) => {
  if (typeof setImmediate === 'function') { setImmediate(done); return; } // Node: a message port would keep it running
  if (typeof MessageChannel === 'undefined') { setTimeout(done, 0); return; }
  if (!port) { const c = new MessageChannel(); c.port1.onmessage = () => waiting.shift()(); port = c.port2; }
  waiting.push(done);
  port.postMessage(0);
});
