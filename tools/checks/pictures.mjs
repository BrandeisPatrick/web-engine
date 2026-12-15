// Before/after pictures, decoded in headless Chrome (no image library needed):
//   diff   the share of pixels that differ by more than 8 of 255 in any channel and the mean difference; with an output
//          file, a picture of the change (changed pixels red over a darkened copy of the first)
//   sheet  panels side by side under a title, each with a label and an optional crop ([x, y, w, h] as fractions of
//          the picture); the spec is JSON { "out", "title", "size" (px per panel, 640), "cols" (panels a row, all),
//          "aspect" (true: a panel the crop's own shape, else square), "panels": [{ "label", "src", "crop" }] }, paths
//          relative to the spec's folder
//   node tools/checks/pictures.mjs diff <a.png> <b.png> [change.png]
//   node tools/checks/pictures.mjs sheet <spec.json>
import fs from 'node:fs';
import path from 'node:path';
import { launchChrome } from '../../test/browser/playwright.config.mjs';
import { isMain } from '../cli.mjs';

const dataUrl = (f) => `data:image/${/\.jpe?g$/i.test(f) ? 'jpeg' : 'png'};base64,${fs.readFileSync(f).toString('base64')}`;

/** { changed: '% of pixels over 8', mean } of two pictures of one size; writes the change picture when `out` is given. */
export async function diffPictures(a, b, out) {
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const r = await page.evaluate(async ([A, B, OUT]) => {
      const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const [ia, ib] = await Promise.all([load(A), load(B)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { error: `sizes differ: ${ia.width}x${ia.height} and ${ib.width}x${ib.height}` };
      const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height; const g = c.getContext('2d');
      g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
      const o = g.createImageData(c.width, c.height);
      let n = 0, s = 0;
      for (let i = 0; i < da.length; i += 4) {
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        s += d; if (d > 8) n++;
        o.data[i] = d > 8 ? 255 : da[i] * 0.3; o.data[i + 1] = d > 8 ? 0 : da[i + 1] * 0.3; o.data[i + 2] = d > 8 ? 0 : da[i + 2] * 0.3; o.data[i + 3] = 255;
      }
      g.putImageData(o, 0, 0);
      return { changed: `${(100 * n / (da.length / 4)).toFixed(3)} %`, mean: +(s / (da.length / 4)).toFixed(3), url: OUT ? c.toDataURL() : null };
    }, [dataUrl(a), dataUrl(b), !!out]);
    if (r.error) throw new Error(r.error);
    if (out) fs.writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64'));
    delete r.url;
    return r;
  } finally { await browser.close(); }
}

/** Write a labelled sheet of panels (see the header). */
export async function sheet(specFile) {
  const spec = JSON.parse(fs.readFileSync(specFile, 'utf8')), dir = path.dirname(path.resolve(specFile)), S = spec.size || 640;
  const cols = Math.min(spec.cols || spec.panels.length, spec.panels.length); // panels a row (all in one by default)
  const panels = spec.panels.map((p) => ({ ...p, url: dataUrl(path.resolve(dir, p.src)) }));
  const browser = await launchChrome();
  try {
    const page = await browser.newPage({ viewport: { width: S * cols + 20 * (cols + 1), height: S + 90 }, deviceScaleFactor: 1 });
    await page.setContent('<body style="margin:0;background:#111;color:#eee;font:16px sans-serif"><div id=t style="padding:8px 20px;font-size:18px"></div><div id=row style="display:flex;flex-wrap:wrap;gap:20px;padding:0 20px 20px"></div></body>');
    await page.evaluate(async ([panels, S, title, keep]) => {
      const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      document.getElementById('t').textContent = title || '';
      for (const p of panels) {
        const box = document.createElement('div'), cv = document.createElement('canvas'), l = document.createElement('div'), im = await load(p.url), [x, y, w, h] = p.crop || [0, 0, 1, 1];
        cv.width = S; cv.height = keep ? Math.round(S * (h * im.height) / (w * im.width)) : S; // keep: the crop's own shape
        cv.getContext('2d').drawImage(im, x * im.width, y * im.height, w * im.width, h * im.height, 0, 0, S, cv.height);
        l.textContent = p.label || ''; l.style.cssText = `padding:4px 0 6px;max-width:${S}px`;
        box.append(l, cv); document.getElementById('row').append(box);
      }
    }, [panels, S, spec.title, !!spec.aspect]);
    const out = path.resolve(dir, spec.out);
    await page.screenshot({ path: out, fullPage: true });
    return out;
  } finally { await browser.close(); }
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'diff' && rest.length >= 2) console.log(path.basename(rest[1]), JSON.stringify(await diffPictures(...rest)));
  else if (cmd === 'sheet' && rest.length === 1) console.log('wrote', await sheet(rest[0]));
  else { console.log('usage: node tools/checks/pictures.mjs diff <a.png> <b.png> [change.png] | sheet <spec.json>'); process.exit(1); }
}
