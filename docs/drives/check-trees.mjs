// node docs/drives/check-trees.mjs
// Compare all levels of the tree images used while arriving by road.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { headlessArgs, repoRoot, startVite, watchErrors } from '../../test/browser/playwright.config.mjs';

const server = process.env.VITE_URL ? { base: process.env.VITE_URL, close() {} } : await startVite();
const args = process.env.EGL_PLATFORM === 'surfaceless'
  ? ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist'] : headlessArgs;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
  for (const [species, key, image, smallAtlas = false] of [
    ['default', 'SPECIES'],
    ['southeast', 'SPECIES_SE', 'atlanta/trees/leaf-cards.webp', true],
    ['southeast', 'SPECIES_SE', 'atlanta/trees/leaf-cards.webp'],
    ['north', 'SPECIES_NORTH', 'nyc/plants/sheet.webp'],
    ['subtropical', 'SPECIES_SUBTROPICAL', 'miami/plants/sheet.webp'],
  ]) {
    const page = await browser.newPage();
    const errors = watchErrors(page);
    await page.goto(server.base + '/dev/drives/');
    const stats = await page.evaluate(async ({ root, species, key, image, smallAtlas }) => {
      const { bakeVegImpostors, buildTreeMeshes, prepareTreeViews } = await import(root + 'world/Vegetation.js');
      const models = await import(root + 'world/VegModels.js');
      const options = { species, seed: 1234, smallAtlas };
      if (image) {
        options.leaves = new Image();
        options.leaves.src = '/' + image;
        await options.leaves.decode();
      }
      const p = WebGL2RenderingContext.prototype, read = p.readPixels;
      let direct = 0, deferred = 0, ticks = 0;
      p.readPixels = function (...args) {
        if (typeof args[6] === 'number') deferred++;
        else direct++;
        return read.apply(this, args);
      };
      const interval = setInterval(() => ticks++, 4);
      const prepared = await prepareTreeViews(options, options.seed);
      clearInterval(interval);
      const { baked, atlas } = prepared;
      if (!baked) throw new Error('Missing tree atlas');
      const sample = [{ x: 0, z: 0, s: 1, hue: .5, kind: 'osm' }];
      const trees = buildTreeMeshes(sample, options, prepared);
      const material = trees.group.getObjectByName('veg-impostors')?.material;
      if (!trees.stats.impostors || material?.map !== baked.albedo || direct) throw new Error('Atlas was not reused');
      const names = models[key], set = models.getVegModels(species);
      const source = names.map(name => {
        const geo = set[name].geo, sphere = geo.boundingSphere;
        return { geo, center: sphere.center.clone(), radius: sphere.radius };
      });
      const size = smallAtlas ? { texSize: 1024, cellPx: 85, ss: 1 } : names.length > 7 ? { cols: 13, cellPx: 157 } : undefined;
      const reference = bakeVegImpostors(source, atlas.levels, size);
      if (!reference || JSON.stringify(reference.layout) !== JSON.stringify(baked.layout) ||
          JSON.stringify(reference.models) !== JSON.stringify(baked.models)) throw new Error('Tree views changed');
      const expected = 2 * Math.ceil(names.length * reference.layout.views / reference.layout.cols);
      if (direct !== expected || deferred !== expected) throw new Error('Unexpected number of row reads');
      let bytes = 0, changed = 0;
      for (const map of ['albedo', 'normal']) {
        const a = baked[map].mipmaps, b = reference[map].mipmaps;
        if (!a.length || a.length !== b.length || !a[0].data.some((v, i) => i % 4 === 3 && v > 128)) throw new Error('Empty tree texture');
        for (let i = 0; i < a.length; i++) {
          if (a[i].width !== b[i].width || a[i].height !== b[i].height) throw new Error('Mip size changed');
          const x = a[i].data, y = b[i].data;
          bytes += x.byteLength;
          for (let j = 0; j < x.length; j++) if (x[j] !== y[j]) changed++;
        }
      }
      if (species === 'default') {
        // An unavailable read must release the temporary context and fall
        // back to the usual near geometry, without rebaking synchronously.
        const wait = p.clientWaitSync;
        p.clientWaitSync = function () { return this.WAIT_FAILED; };
        const fallback = await prepareTreeViews({ ...options, smallAtlas: true }, options.seed);
        p.clientWaitSync = wait;
        const near = buildTreeMeshes(sample, options, fallback);
        if (fallback.baked || near.stats.impostors || near.count !== 1 || direct !== expected) throw new Error('Bad tree fallback');
      }
      return { species, smallAtlas, views: names.length * reference.layout.views, rows: expected, ticks, bytes, changed };
    }, { root: '/@fs/' + repoRoot.replaceAll('\\', '/') + 'src/', species, key, image, smallAtlas });
    console.log(stats);
    assert.deepEqual(errors, []);
    assert.ok(stats.ticks > 0 && stats.bytes > 0);
    assert.equal(stats.changed, 0);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
