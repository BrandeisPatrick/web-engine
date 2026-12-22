// Texture-array packing worker (module worker; TextureSets.makeTextureArray's pool, core/WorkerPool.js): one photo layer
// per message, its decoded maps read back through an OffscreenCanvas and packed by the main thread's own code.
//   in : { maps: [ImageBitmap | null, ...] (albedo, normal, roughness, AO; transferred), S, tint }
//   out: { A, N (S x S RGBA8, transferred), ms } | { error }
import { packLayer, pixelsOf } from './pbrPack.js';

let g = null;

self.onmessage = ({ data: { maps, S, tint } }) => {
  try {
    const t = performance.now();
    if (!g || g.canvas.width !== S) g = new OffscreenCanvas(S, S).getContext('2d', { willReadFrequently: true });
    const A = new Uint8Array(S * S * 4), N = new Uint8Array(S * S * 4);
    packLayer(maps.map((m) => { if (!m) return null; const d = pixelsOf(m, S, g); m.close(); return { d, up: false }; }), S, tint, A, N);
    self.postMessage({ A, N, ms: performance.now() - t }, [A.buffer, N.buffer]);
  } catch (e) {
    self.postMessage({ error: String((e && e.message) || e) });
  }
};
