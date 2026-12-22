// The block encoder in a worker (module worker; TextureCompress.js "In a worker", core/WorkerPool.js): its own code on a
// WebGL context of the worker's own.
//   in : { items: [{ kind, width, height, colorSpace, minFilter, generateMipmaps, and data, layers (an array's RGBA8
//        pixels) or bitmap }] }, the pixels transferred
//   out: 'ready' once it has a context with the BC formats ({ error } without one); then { done: per item { mips:
//        [{ data, width, height }] per level, ms } or { why, data } (the pixels given back) }
import * as THREE from 'three';
import { compressFormats, encodeTexture, overlapped, planTexture } from './TextureCompress.js';

let renderer = null;

async function encode({ kind, width, height, layers, data, bitmap, ...filters }) {
  const t0 = performance.now(), tex = data ? new THREE.DataArrayTexture(data, width, height, layers) : new THREE.Texture(bitmap);
  Object.assign(tex, filters, { flipY: false, needsUpdate: true });
  try {
    const p = planTexture(renderer, tex, kind, 'bc');
    if (typeof p === 'string') return { why: p, data };
    const { mips } = await encodeTexture(renderer, tex, p);
    if (renderer.getContext().isContextLost()) return { why: 'context lost', data };
    return { mips, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { why: String((e && e.message) || e), data };
  } finally {
    tex.dispose();
    if (bitmap) bitmap.close();
  }
}

self.onmessage = async ({ data: { items } }) => {
  const done = [];
  await overlapped(items, (o) => o.width * o.height, async (o, i) => { done[i] = await encode(o); });
  self.postMessage({ done }, done.flatMap((r) => (r.mips ? r.mips.map((m) => m.data.buffer) : r.data ? [r.data.buffer] : [])));
};

try {
  renderer = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(1, 1), antialias: false, powerPreference: 'high-performance' });
  const { family, reason } = compressFormats(renderer, 'bc');
  self.postMessage(family ? 'ready' : { error: reason });
} catch (e) {
  self.postMessage({ error: String((e && e.message) || e) });
}
