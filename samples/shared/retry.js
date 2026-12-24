// A city is some hundred downloads, and one that a server answers with "busy" (503) or a phone's radio drops used to stop
// the start. retryDownloads() makes the page's downloads try again, twice, after 0.6 and 2 s: every fetch() that only reads
// (three's FileLoader, so .glb and .hdr files, too) and every picture of three's ImageLoader (TextureLoader). A file that
// is not there (404) fails at once, as before, and so does a request that was aborted.
//   import { retryDownloads } from './retry.js';   retryDownloads();   // once, before the first download
import * as THREE from 'three';

const BUSY = new Set([408, 425, 429, 500, 502, 503, 504]);
let on = false;

/** fetch `get`, tried again after each of `waits` (ms) when the network drops it or the server is busy. */
export function retrying(get, waits = [600, 2000]) {
  return async (/** @type {any} */ url, /** @type {any} */ init) => {
    const reads = /^(GET|HEAD)$/i.test(init?.method || url?.method || 'GET'), signal = init?.signal || url?.signal;
    for (let k = 0; ; k++) {
      const last = !reads || k >= waits.length;
      try {
        const r = await get(url, init);
        if (last || !BUSY.has(r.status)) return r;
      } catch (e) { if (last || signal?.aborted || /** @type {any} */ (e)?.name === 'AbortError') throw e; }
      await new Promise((r) => setTimeout(r, waits[k]));
    }
  };
}

/** `load` (url, onLoad, onProgress, onError) of a picture loader, tried again likewise (a picture's error does not say why). */
export function retryingImage(load, waits = [600, 2000]) {
  return function (/** @type {string} */ url, /** @type {any} */ onLoad, /** @type {any} */ onProgress, /** @type {any} */ onError) {
    let k = 0;
    const again = (/** @type {any} */ e) => {
      if (k < waits.length) setTimeout(() => load.call(this, url, onLoad, onProgress, again), waits[k++]);
      else if (onError) onError(e);
    };
    return load.call(this, url, onLoad, onProgress, again);
  };
}

export function retryDownloads() {
  if (on) return;
  on = true;
  globalThis.fetch = retrying(globalThis.fetch.bind(globalThis));
  THREE.ImageLoader.prototype.load = retryingImage(THREE.ImageLoader.prototype.load);
}
