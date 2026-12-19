// Start Here preloads a distant neighborhood while the game can still
// render from the old camera. Deliberately hold the first tile in flight.
import assert from 'node:assert/strict';
import { TileStreamer } from '../src/world/TileStreamer.js';

const here = { x: 0, y: 3, z: 0, h: 3 };
const there = { ...here, x: 1000 };

function setup() {
  const stream = new TileStreamer({ budgetMs: 40 });
  const layer = stream.addLayer({ name: 'street', radius: 50, keep: 10 });
  const visible = new Set(), bad = [];
  function tile(i, x, wait) {
    const t = stream.addTile(layer, i, 0, {
      minX: x, maxX: x + 5, minZ: 0, maxZ: 5,
      build(level, from) {
        if (level !== 1 || from !== 0) bad.push([i, level, from]);
        const result = { bytes: 4, attach() {
          if (visible.has(i)) bad.push(['duplicate', i]);
          visible.add(i);
        } };
        return wait ? wait.then(() => result) : result;
      },
      dispose() { assert.ok(visible.delete(i)); },
    });
    return t;
  }
  return { stream, tile, visible, bad };
}

{
  const { stream, tile, visible, bad } = setup();
  let release;
  const blocked = new Promise(done => { release = done; });
  tile(0, 0); tile(1, 1000, blocked); tile(2, 1010); tile(3, 1020);
  stream.update(here, 1 / 30);
  assert.deepEqual([...visible], [0]);
  const loading = stream.prewarm(there);
  stream.update(here, 1 / 30);
  release();
  await loading;
  stream.update(there, 1 / 30);
  assert.deepEqual(bad, [], 'loading attached a tile twice or built a level-zero mesh');
  assert.deepEqual([...visible].sort(), [1, 2, 3]);
  assert.equal(stream.stats.residentBytes, 12);
  stream.update(here, 1 / 30);
  assert.deepEqual([...visible], [0]);
  assert.equal(stream.stats.residentBytes, 4);
  stream.disposeAll();
  assert.equal(visible.size, 0);
  assert.equal(stream.stats.residentBytes, 0);
}

// A pending tile shared with the old view must finish before travel, and
// two quick requests must not replace each other's destination mid-build.
{
  const { stream, tile, visible, bad } = setup();
  let release;
  const blocked = new Promise(done => { release = done; });
  tile(0, 0, blocked);
  tile(1, 1000);
  stream.update(here, 1 / 30);
  assert.equal(stream.stats.building, 1);
  const order = [];
  const first = stream.prewarm(here, { onProgress: () => order.push(0) });
  const second = stream.prewarm(there, { onProgress: () => order.push(1) });
  release();
  assert.deepEqual(await Promise.all([first, second]), [1, 1]);
  assert.deepEqual(order, [0, 1]);
  assert.deepEqual(bad, []);
  stream.update(there, 1 / 30);
  assert.deepEqual([...visible], [1]);
  assert.equal(stream.stats.residentBytes, 4);
}

// A failed progress callback must never leave the live queue suspended.
{
  const { stream, tile, visible } = setup();
  tile(0, 0);
  tile(1, 1000);
  await assert.rejects(stream.prewarm(there, { onProgress() { throw new Error('interrupted'); } }), /interrupted/);
  stream.update(here, 1 / 30);
  assert.deepEqual([...visible], [0]);
  stream.enabled = false;
  await stream.prewarm(there);
  assert.equal(stream.enabled, false);
}
console.log('PASS camera updates during travel, pending tiles, overlapping destinations and recovery');
