// node docs/drives/check-relief.mjs
// Compare the background and ordinary shaders on the same device. Also
// exercise switching programs and reading nonzero texture-array offsets.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { headlessArgs, repoRoot, startVite, watchErrors } from '../../test/browser/playwright.config.mjs';

const server = process.env.VITE_URL ? { base: process.env.VITE_URL, close() {} } : await startVite();
const args = process.env.EGL_PLATFORM === 'surfaceless'
  ? ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist'] : headlessArgs;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
  const page = await browser.newPage();
  const errors = watchErrors(page);
  await page.goto(server.base + '/dev/drives/');
  const checks = await page.evaluate(async root => {
    const { Engine } = await import(root + 'core/Engine.js');
    const { synthReliefLater, synthRelief, synthLayer, disposeSynth } = await import(root + 'render/MaterialSynth.js');
    const { TextureSets, makeTextureArray } = await import(root + 'render/TextureSets.js');
    const { PBR_SETS } = await import(root + 'world/FacadeTextures.js');
    const { RELIEF_TILE } = await import(root + 'world/RoadRelief.js');
    const engine = new Engine({ renderer: { antialias: false } });
    const arrival = new Engine({ renderer: { antialias: false } });
    const { renderer } = engine, gl = renderer.getContext(), checks = [];
    try {
      const sizes = [256, 512];
      const background = await Promise.all(sizes.map(size => synthReliefLater(renderer, size, RELIEF_TILE)));
      for (const [i, size] of sizes.entries()) {
        const reference = synthRelief(renderer, size, RELIEF_TILE), data = background[i];
        let changed = 0;
        for (let j = 0; j < reference.length; j++) if (data[j] !== reference[j]) changed++;
        checks.push({ size, layers: 1, bytes: data.byteLength, changed, glError: gl.getError(),
          varied: data.some(v => v < 90) && data.some(v => v > 185) });
      }
      // With no photos the city synthesises the entire facade array.
      // Failing the deferred read and succeeding on a retry must not
      // hide a regression which would block the highway controls.
      const size = 1024, n = size * size * 4, A = new Uint8Array(n), N = new Uint8Array(n);
      const sets = PBR_SETS.map(s => ({ ...s, id: null }));
      const r = arrival.renderer, read = r.readRenderTargetPixels.bind(r);
      let direct = 0;
      r.readRenderTargetPixels = (...args) => { direct++; return read(...args); };
      TextureSets.configure({ synth: 'async' });
      const materials = makeTextureArray(r, sets, { size, manifest: { sets: {} }, free: false, ktx2: false });
      const road = synthReliefLater(r, sizes[0], RELIEF_TILE);
      const array = await materials;
      if (!(await road).every((v, i) => v === background[0][i])) throw new Error('Road changed during facade synthesis');
      const again = await synthReliefLater(r, sizes[0], RELIEF_TILE);
      if (!again.every((v, i) => v === background[0][i])) throw new Error('Road changed after facade synthesis');
      if (direct) throw new Error('Unexpected synchronous texture read');
      for (const [i, set] of sets.entries()) {
        synthLayer(renderer, set, size, 97 + i * 13, A, N, 0);
        let changed = 0;
        for (let j = 0; j < n; j++) {
          if (array.albedo.image.data[n * i + j] !== A[j]) changed++;
          if (array.normal.image.data[n * i + j] !== N[j]) changed++;
        }
        checks.push({ role: set.role, size, layers: 2, bytes: A.length + N.length, changed,
          glError: gl.getError() || r.getContext().getError(),
          varied: [A, N].every(data => data.some((v, j) => v !== data[j % 4])) });
      }
      array.albedo.dispose();
      array.normal.dispose();
    } finally {
      disposeSynth(renderer);
      disposeSynth(arrival.renderer);
      engine.dispose();
      arrival.dispose();
    }
    return checks;
  }, '/@fs/' + repoRoot.replaceAll('\\', '/') + 'src/');
  assert.deepEqual(errors, []);
  for (const check of checks) {
    console.log(check);
    assert.equal(check.glError, 0);
    assert.ok(check.varied);
    assert.equal(check.bytes, check.size ** 2 * 4 * check.layers);
    assert.equal(check.changed, 0);
  }
} finally {
  await browser?.close();
  await server.close();
}
