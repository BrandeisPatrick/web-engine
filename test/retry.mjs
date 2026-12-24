// The city kit's downloads try again (samples/shared/retry.js).   node test/retry.mjs
import assert from 'node:assert/strict';
import { retrying, retryingImage } from '../samples/shared/retry.js';

const W = [1, 1], answers = (...list) => { const f = async () => { f.n++; const a = list.shift(); if (a instanceof Error) throw a; return { status: a, ok: a === 200 }; }; f.n = 0; return f; };
const ask = async (list, init) => { const f = answers(...list); try { return [(await retrying(f, W)('x', init)).status, f.n]; } catch (e) { return [e.name, f.n]; } };
const abort = Object.assign(new Error('stopped'), { name: 'AbortError' }), drop = new TypeError('Failed to fetch');
assert.deepEqual(await ask([503, 200]), [200, 2]); assert.deepEqual(await ask([drop, 503, 200]), [200, 3]);
assert.deepEqual(await ask([503, 503, 503, 200]), [503, 3]); assert.deepEqual(await ask([drop, drop, drop]), ['TypeError', 3]);
console.log('PASS  a busy server or a dropped connection: asked again twice, then the last answer');
assert.deepEqual(await ask([404, 200]), [404, 1]); assert.deepEqual(await ask([abort, 200]), ['AbortError', 1]); assert.deepEqual(await ask([503, 200], { method: 'POST' }), [503, 1]);
console.log('PASS  a missing file, an aborted request and a request that writes: asked once');
const picture = (bad) => new Promise((done) => {
  let n = 0; const L = { load: retryingImage(function (url, ok, _p, no) { assert.equal(this, L); setTimeout(() => (n++ < bad ? no('error') : ok(url)), 0); }, W) };
  L.load('a.jpg', (u) => done([u, n]), null, (e) => done([e, n]));
});
assert.deepEqual(await picture(0), ['a.jpg', 1]); assert.deepEqual(await picture(2), ['a.jpg', 3]); assert.deepEqual(await picture(9), ['error', 3]);
console.log('PASS  a picture likewise, its loader the same');
