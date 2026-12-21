// The micro detail's layers (render/MicroDetail.js) as a picture: each layer (grain, grass, bark, wood) drawn on the
// GPU as the game draws it at load, a row of three panels: lit from the upper left (its normal times its albedo
// factor), the albedo factor alone, the second value (roughness change; a dry blade on grass). For tuning the layers
// in MaterialSynth.js (kinds grain, blades, bark, wood) without driving to a sidewalk.
//   node tools/checks/micro-layers.mjs <out.png> [--size=512]
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../cli.mjs';
import { openPage, parseArgs, repoRoot } from './lib.mjs';

/** Draw the layers; resolves the PNG's bytes. */
export async function microLayers({ size = 512 } = {}) {
  const { page, close } = await openPage('atlanta-drive', 'autostart=1&nostream=1&notraffic&quality=mobile&micro=0');
  try {
    const url = await page.evaluate(async ({ src, size }) => {
      const { synthMicro } = await import(src);
      const { MICRO_TILES } = await import(src.replace('MaterialSynth', 'MicroDetail'));
      const kinds = ['grain', 'blades', 'bark', 'wood'], S = size;
      const D = synthMicro(window.__sample.game.renderer, S, kinds.map((kind, i) => ({ kind, size: MICRO_TILES[i] })));
      const c = document.createElement('canvas'); c.width = S * 3; c.height = S * kinds.length;
      const g = c.getContext('2d'), im = g.createImageData(S * 3, S * kinds.length), L = [-0.5, 0.5, 0.7], ln = Math.hypot(...L);
      for (let l = 0; l < kinds.length; l++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = ((l * S + y) * S + x) * 4, nx = D[i] / 127.5 - 1, ny = D[i + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const a = D[i + 2] / 127.5, s = D[i + 3];
        const lit = Math.max(0, (nx * L[0] + -ny * L[1] + nz * L[2]) / ln) * a * 200;
        for (const [k, v] of [[0, lit], [1, a * 127.5], [2, s]]) {
          const o = ((l * S + y) * S * 3 + k * S + x) * 4;
          im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, v); im.data[o + 3] = 255;
        }
      }
      g.putImageData(im, 0, 0);
      return c.toDataURL('image/png');
    }, { src: `/@fs${path.join(repoRoot, 'src/render/MaterialSynth.js')}`, size });
    return Buffer.from(url.split(',')[1], 'base64');
  } finally { await close(); }
}

if (isMain(import.meta.url)) {
  const { _: [out], size } = parseArgs();
  if (!out) { console.error('usage: node tools/checks/micro-layers.mjs <out.png> [--size=512]'); process.exit(1); }
  fs.writeFileSync(out, await microLayers({ size: +(size || 512) }));
  console.log(`wrote ${out}`);
}
