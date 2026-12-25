// web-engine poster: the first picture of an embedded scene (web/embed.js), drawn by the scene itself: same camera,
// same light, see-through where the canvas is, in the shape the element has in a window of --window (1280x720). Put it
// in the page as the <img> inside the embed's element; a second one for phones goes in a <picture>.
import fs from 'node:fs';
import path from 'node:path';
import { CliError } from './cli.mjs';
import { serve, browser, open } from './page.mjs';

export async function run({ args, flags, log }) {
  const sel = flags.selector;
  if (typeof sel !== 'string') throw new CliError('BAD_ARGUMENTS', 'which scene? --selector is missing', 'web-engine poster --selector="#car" --out=car.webp');
  const width = +flags.width || 1600, file = path.resolve(typeof flags.out === 'string' ? flags.out : 'poster.webp');
  const type = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }[path.extname(file)];
  if (!type) throw new CliError('BAD_ARGUMENTS', `cannot write ${path.extname(file) || 'a file without an ending'}`, 'use .webp, .png or .jpg');
  const win = /^(\d+)x(\d+)$/.exec(flags.window || '1280x720');
  if (!win) throw new CliError('BAD_ARGUMENTS', `--window=${flags.window} is not a size`, '--window=390x844');
  const s = await serve(args[0], flags.page), b = await browser(args[0]).catch(async (e) => { await s.close(); throw e; });
  try {
    log(`opening ${s.url}`);
    const p = await open(b, s.url, { wait: false, timeout: +flags.timeout || 90, context: { reducedMotion: 'reduce', viewport: { width: +win[1], height: +win[2] } } });
    const r = await p.page.evaluate(async ({ sel, width, type }) => {
      const host = document.querySelector(sel);
      if (!host || !host.embed) return { why: host ? 'has no scene in it (embedScene was not called on it)' : 'is not on the page' };
      const ratio = host.clientHeight / host.clientWidth;
      Object.assign(host.style, { position: 'fixed', left: 0, top: 0, width: `${width}px`, height: `${Math.round(width * ratio)}px`, aspectRatio: 'auto', margin: 0 });
      let state = await Promise.race([host.embed.ready, new Promise((d) => setTimeout(() => d(''), 1500))]);
      if (!host.embed.scene) state = await host.embed.play();
      if (!host.embed.scene) return { why: `did not load: ${host.embed.reason || state}` };
      host.embed.pause();
      const e = host.embed.scene.engine, c = host.querySelector('canvas');
      e.setPixelRatio(1); e.resize(); for (let i = 0; i < 6; i++) e.tick(0);
      return { data: c.toDataURL(type, 0.86), w: c.width, h: c.height };
    }, { sel, width, type });
    if (r.why) throw new CliError('NOT_FOUND', `${sel} ${r.why}`, 'open the page and look for the element with data-embed on it');
    const bytes = Buffer.from(r.data.split(',')[1], 'base64');
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes);
    return { data: { file, width: r.w, height: r.h, kb: Math.round(bytes.length / 1024) }, text: `${file}: ${r.w} x ${r.h}, ${Math.round(bytes.length / 1024)} KB\n<img src="..." width="${r.w}" height="${r.h}" alt="what it shows">` };
  } finally { await b.close(); await s.close(); }
}
