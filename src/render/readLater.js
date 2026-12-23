// Pixels read back without a wait. A plain gl.readPixels stops the main thread until the GPU has worked off everything
// queued before it (2 s of Atlanta's load in one call, after the warm-up's frames); here the pixels go into a buffer on
// the GPU's side, and the promise resolves once a fence says they are there, the main thread free meanwhile.
// (three's readRenderTargetPixelsAsync asks the driver first whether it can read the format, and that question waits for
// everything queued, too.)

/**
 * The bound target's pixels (0, 0) to (w, h), once the GPU is done with them; the target may be drawn into again, or
 * disposed of, at once. Rejects when the fence has not come after a minute, or the context is lost.
 * @template {ArrayBufferView} T
 * @param {WebGL2RenderingContext} gl
 * @param {number} w
 * @param {number} h
 * @param {number} format  gl.RGBA, gl.RGBA_INTEGER...
 * @param {number} type  gl.FLOAT, gl.UNSIGNED_BYTE...
 * @param {T} out  filled, and what the promise resolves to
 * @returns {Promise<T>}
 */
export async function readLater(gl, w, h, format, type, out) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, w, h, format, type, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  for (const t0 = performance.now(); ;) {
    await new Promise((r) => setTimeout(r, 4));
    const s = gl.clientWaitSync(sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
    if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) break;
    if (s !== gl.TIMEOUT_EXPIRED || performance.now() - t0 > 60000) { gl.deleteBuffer(buf); gl.deleteSync(sync); throw new Error('no readback'); }
  }
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.deleteBuffer(buf); gl.deleteSync(sync);
  return out;
}
