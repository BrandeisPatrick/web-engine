// The highway and its destination share the graphics device. Check that a
// pending road texture leaves the renderer usable and a failed fence leaves
// the usual synchronous path available. Real pixels are checked in Chromium.
import assert from 'node:assert/strict';
import { createRoadRelief, prepareRoadRelief } from '../src/world/RoadRelief.js';
import { synthLayer, synthReliefLater } from '../src/render/MaterialSynth.js';
import { makeTextureArray, TextureSets } from '../src/render/TextureSets.js';

const size = 8, pixels = Uint8Array.from({ length: size * size * 4 }, (_, i) => i);

function renderer(fail) {
  const outer = {};
  let target = outer, bound, queued, reads = 0;
  const gl = {
    TIMEOUT_EXPIRED: 1, CONDITION_SATISFIED: 2,
    createBuffer: () => ({ polls: 0 }),
    bindBuffer(key, value) { bound = value; },
    bufferData(key, n) { assert.equal(n, pixels.byteLength); },
    readPixels(x, y, w, h, format, type, offset) {
      queued = bound;
      assert.deepEqual([x, y, w, h, offset], [0, 0, size, size, 0]);
    },
    fenceSync() { return queued; },
    flush() {}, deleteSync() {}, deleteBuffer() {},
    clientWaitSync(sync, flags, timeout) {
      assert.equal(timeout, 0);
      if (!sync.polls++) return gl.TIMEOUT_EXPIRED;
      return fail ? -1 : gl.CONDITION_SATISFIED;
    },
    getBufferSubData(key, offset, data) {
      assert.equal(bound.polls, 2);
      data.set(pixels);
    },
  };
  return {
    capabilities: { getMaxAnisotropy: () => 1 },
    autoClear: true, getContext: () => gl,
    getRenderTarget: () => target,
    setRenderTarget(t) { target = t; },
    programs: [],
    render(scene) {
      assert.equal(target.width, size);
      const { fragmentShader, version } = scene.children[0].material;
      this.programs.push({ fragmentShader, version });
    },
    readRenderTargetPixels(rt, x, y, w, h, data) { reads++; data.set(pixels); },
    check(syncReads) {
      assert.equal(target, outer);
      assert.equal(this.autoClear, true);
      assert.equal(bound, null);
      assert.equal(reads, syncReads);
    },
  };
}

TextureSets.configure({ synth: 'async', log: false });
for (const fail of [false, true]) {
  const r = renderer(fail), pending = prepareRoadRelief(r, { size });
  r.check(0); // before even the first poll
  if (fail) await assert.rejects(pending, /no readback/);
  else await pending;
  r.check(0);
  const result = createRoadRelief(r, { size });
  r.check(fail ? 1 : 0);
  assert.deepEqual(result.texture.image.data, pixels);
  assert.equal(result.uniforms.uRelief.value, result.texture);
  assert.equal(await prepareRoadRelief(r, { size }), result);
  if (!fail) {
    // A later facade must get the full program. Once compiled it can also
    // draw the road, so asking for the road again keeps that program.
    synthLayer(r, { role: 'brick' }, size, 0, pixels.slice(), pixels.slice(), 0);
    await synthReliefLater(r, size, 2);
    const [road, brick, normal, again] = r.programs;
    assert.notEqual(brick.fragmentShader, road.fragmentShader);
    assert.ok(brick.version > road.version);
    assert.deepEqual(normal, brick);
    assert.deepEqual(again, brick);
  }

  const other = renderer(fail);
  const array = await makeTextureArray(other, [{ role: 'brick' }, { role: 'glass' }],
    { size, manifest: { sets: {} }, ktx2: false, free: false });
  other.check(fail ? 4 : 0);
  for (const texture of [array.albedo, array.normal]) {
    assert.deepEqual(texture.image.data, new Uint8Array([...pixels, ...pixels]));
  }
}
console.log('Road relief and material arrays, deferred reads, cache and fallback passed');
