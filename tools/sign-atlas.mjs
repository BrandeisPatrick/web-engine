#!/usr/bin/env node
// Sign atlas: a city's invented words and marks (samples/<city>-drive/names.json) drawn at build time into one texture
// per tier, desktop 2048 x 2048 and phones 1024 x 1024, compressed like the repository's texture sets (KTX2: Basis
// UASTC + Zstandard, sRGB, mips; tools/compress-textures.mjs's encoder), with an index of where each sign is. Signs
// are not placed in the world by this tool.
//
//   node tools/sign-atlas.mjs [--city atlanta] [--out samples/public/<city>/signs/] [--sheet <prefix>] [--rdo 1]
//
// Writes signs-2048.ktx2, signs-1024.ktx2 and signs.json: cells { 'brand:<id>' (its sign shape), 'crown:<place id>'
// (the short words and mark alone, for the top of a tower), 'board:<place id>' (the full name on a board) ->
// [u0, v0, u1, v1] }, three.js UVs (v up from the bottom of the picture), the same in both files. RGB is the sign by day;
// A is its shape: 1 over a board, 0 outside a disc sign and around a crown's or channel letters' strokes (the field
// colour lies under them, so filtering adds no fringe). Cells sit on an 8 px grid at 2048 (4 at 1024, one Basis
// block) with an 8 px gutter of the cell's own colour; equal signs share a cell. --sheet writes <prefix>-<n>.png:
// every brand and place with its name, for a person to look at once per city.
//
// Drawing needs a canvas with fonts: the tool opens the installed Chrome (launchChrome of the browser tests) on a blank
// page served from memory (no server, no port) and draws there with src/world/Marks.js. Letters depend on the
// machine's fonts (FONTS: macOS has every one); rerun it on the same kind of machine to keep the look.
//   export SIGNS, FONTS, brandsOf(names), signCells(names), signAtlas(opts)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIVERIES } from '../src/world/Liveries.js';
import { encodeKtx2 } from './compress-textures.mjs';
import { launchChrome } from '../test/browser/playwright.config.mjs';
import { runCli } from './cli.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Sign shapes a brand may use: [width, height] of its cell in pixels at 2048 before the fit scale. */
export const SIGNS = { band: [384, 64], box: [256, 96], pylon: [112, 256], disc: [144, 144], blade: [80, 256], letters: [384, 80], banner: [112, 256] };
const PLACE_SIGNS = { crown: [448, 80], board: [448, 72] };
/** Typefaces a name may be lettered in: CSS font with {s} for the size in pixels. */
export const FONTS = {
  sans: '700 {s}px "Helvetica Neue", Helvetica, Arial, sans-serif',
  serif: '700 {s}px Georgia, "Times New Roman", serif',
  condensed: '700 {s}px "DIN Condensed", "Arial Narrow", sans-serif',
  round: '700 {s}px "Arial Rounded MT Bold", "Avenir Next", sans-serif',
  geometric: '600 {s}px Futura, "Avenir Next", "Century Gothic", sans-serif',
  slab: '700 {s}px Rockwell, "American Typewriter", serif',
};

export const SPEC = {
  city: { type: 'string', def: 'atlanta', help: 'the city: reads samples/<city>-drive/names.json' },
  out: { type: 'string', help: 'output folder (default samples/public/<city>/signs/)' },
  sheet: { type: 'string', help: 'also write picture sheets <prefix>-<n>.png of every brand and place' },
  rdo: { type: 'number', def: 1, help: 'UASTC rate-distortion lambda (0 = off; higher = smaller, softer)' },
};

/** The brands with each livery brand's word, name, mark and colours ([field, ink, mark]) taken from its livery. */
export function brandsOf(names) {
  return names.brands.map((b) => {
    const l = b.livery && LIVERIES.find((v) => v.id === b.livery);
    if (!l) return b;
    const band = l.layout === 'band';
    return { ...b, word: l.lines[0], name: l.name, mark: [l.mark], colors: [band ? l.panel : l.paint, l.ink, band ? l.ink : l.accent], font: l.serif ? 'serif' : 'sans' };
  });
}

/** Every sign of a city: { id, style, word, mark, colors, font, size: [w, h] at 2048 }, equal ones once (ids: all of them). */
export function signCells(names) {
  const all = [
    ...brandsOf(names).map((b) => ({ id: `brand:${b.id}`, style: b.sign, word: b.word, mark: b.mark, colors: b.colors, font: b.font, size: SIGNS[b.sign] })),
    ...names.places.flatMap((p) => ['crown', 'board'].map((style) => ({ id: `${style}:${p.id}`, style, word: style === 'crown' ? p.short : p.name, mark: p.mark, colors: p.colors, font: p.font, size: PLACE_SIGNS[style] }))),
  ];
  const by = new Map();
  for (const c of all) {
    const key = JSON.stringify([c.style, c.word, c.mark, c.colors, c.font || 'sans']);
    if (by.has(key)) by.get(key).ids.push(c.id); else by.set(key, { ...c, font: c.font || 'sans', ids: [c.id] });
  }
  return [...by.values()];
}

/** Shelf-pack the cells into S x S at the largest scale that fits; sets cell.rect [x, y, w, h] (px at S). */
function pack(cells, S = 2048, grid = 8) {
  const up = (v) => Math.ceil(v / grid) * grid;
  const order = [...cells].sort((a, b) => b.size[1] - a.size[1] || b.size[0] - a.size[0]);
  for (let s = 1; s > 0.2; s *= 0.97) {
    let x = grid, y = grid, row = 0, ok = true;
    for (const c of order) {
      const w = up(c.size[0] * s), h = up(c.size[1] * s);
      if (x + w + grid > S) { x = grid; y += row + grid; row = 0; }
      if (y + h + grid > S) { ok = false; break; }
      c.rect = [x, y, w, h]; x += w + grid; row = Math.max(row, h);
    }
    if (ok) return s;
  }
  throw new Error('sign-atlas: the signs do not fit');
}

// ------------------------------------------------------------------ drawing (runs in the page)
/* global document, btoa */
async function drawInPage({ cells, S, fonts, sheet, title }) {
  const { drawMark } = await import('/src/world/Marks.js');
  for (const f of Object.values(fonts)) await document.fonts.load(f.replace('{s}', '20'));
  const k = S / 2048, canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const C = canvas(S, S), A = canvas(S, S), gc = C.getContext('2d'), ga = A.getContext('2d');
  ga.fillStyle = '#000'; ga.fillRect(0, 0, S, S);
  const font = (f, s) => fonts[f].replace('{s}', s.toFixed(2));
  const rect = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  /** The size (px) at which every one of `L` fits width w, at most h. */
  const fit = (L, f, h, w, spacing = 0) => {
    gc.font = font(f, h); gc.letterSpacing = '0px';
    return Math.min(h, ...L.map((s) => h * w / (gc.measureText(s).width * (1 + spacing) || 1)));
  };
  /** One line at size sz centred at (cx, cy) (starting at cx with left); on the alpha canvas too when `cut`. */
  const text = (s, f, sz, cx, cy, col, { cut = false, spacing = 0, left = false } = {}) => {
    for (const g of cut ? [gc, ga] : [gc]) {
      g.font = font(f, sz); g.letterSpacing = `${(sz * spacing).toFixed(2)}px`; g.fillStyle = g === ga ? '#fff' : col;
      g.textAlign = left ? 'left' : 'center'; g.textBaseline = 'middle'; g.fillText(s, cx, cy + sz * 0.05);
      g.letterSpacing = '0px';
    }
  };
  /** `word` on one line or (n 2) two, whichever is larger, centred at (cx, cy), every line at one size (fits h and w). */
  const block = (word, n, f, cx, cy, h, w, col) => {
    let L = [word], sz = fit(L, f, h, w);
    if (n > 1) { const L2 = lines(word, 2), s2 = fit(L2, f, h, w); if (s2 > sz * 1.15) { L = L2; sz = s2; } }
    L.forEach((s, i) => text(s, f, sz, cx, cy + (i - (L.length - 1) / 2) * sz * 1.12, col));
  };
  const lines = (s, n) => { // up to n lines, split at the spaces nearest equal length
    const w = s.split(' ');
    if (n < 2 || w.length < 2) return [s];
    let best = 1, d = Infinity;
    for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' ').length, b = w.slice(i).join(' ').length; if (Math.abs(a - b) < d) { d = Math.abs(a - b); best = i; } }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  };
  const put = (g, shape, cx, cy, r, col, cut) => { g.save(); g.translate(cx, cy); g.scale(1, -1); drawMark(g, shape, 0, 0, r, 1, col, cut); g.restore(); };
  /** A mark: one shape in `col`, or a badge in `col` with the symbol knocked out of it in `bg`; `cut`: on the alpha canvas too. */
  const mark = (m, cx, cy, r, col, bg, cut = false) => {
    const tri = m[0] === 'triangle', sr = r * (tri ? 0.44 : 0.56), sy = cy + (tri ? r * 0.22 : 0);
    if (m.length === 1) put(gc, m[0], cx, cy, r, col, bg);
    else { put(gc, m[0], cx, cy, r, col, bg); put(gc, m[1], cx, sy, sr, bg, col); }
    if (cut) { put(ga, m[0], cx, cy, r, '#fff', m.length > 1 ? '#fff' : '#000'); if (m.length > 1) put(ga, m[1], cx, sy, sr, '#fff', '#fff'); }
  };
  const frame = (x, y, w, h, col, t) => { gc.strokeStyle = col; gc.lineWidth = t; gc.strokeRect(x + t * 1.5, y + t * 1.5, w - t * 3, h - t * 3); };

  for (const c of cells) {
    const [x, y, w, h] = c.rect.map((v) => v * k), [field, ink, markCol = ink] = c.colors, f = c.font, word = c.word;
    rect(gc, field, x - 4 * k, y - 4 * k, w + 8 * k, h + 8 * k); // the gutter takes the cell's colour
    const solid = !['letters', 'crown', 'disc'].includes(c.style);
    if (solid) rect(ga, '#fff', x, y, w, h);
    if (c.style === 'band' || c.style === 'board') {
      frame(x, y, w, h, ink, h * 0.035);
      mark(c.mark, x + h * 0.62, y + h / 2, h * 0.32, markCol, field);
      block(word, 1, f, x + (h * 1.15 + w - h * 0.35) / 2, y + h / 2, h * 0.46, w - h * 1.5, ink);
    } else if (c.style === 'box') {
      frame(x, y, w, h, ink, h * 0.03);
      mark(c.mark, x + h * 0.52, y + h / 2, h * 0.3, markCol, field);
      block(word, 2, f, x + (h * 0.98 + w - h * 0.22) / 2, y + h / 2, h * 0.36, w - h * 1.2, ink);
    } else if (c.style === 'pylon') {
      const split = y + h * 0.56;
      frame(x, y, w, split - y, ink, w * 0.03);
      mark(c.mark, x + w / 2, y + (split - y) / 2, w * 0.33, markCol, field);
      rect(gc, ink, x, split, w, y + h - split);
      block(word, 2, f, x + w / 2, (split + y + h) / 2, h * 0.16, w * 0.84, field);
    } else if (c.style === 'disc') {
      const R = Math.min(w, h) / 2, cx = x + w / 2, cy = y + h / 2;
      ga.fillStyle = '#fff'; ga.beginPath(); ga.arc(cx, cy, R * 0.98, 0, Math.PI * 2); ga.fill();
      gc.strokeStyle = ink; gc.lineWidth = R * 0.06; gc.beginPath(); gc.arc(cx, cy, R * 0.88, 0, Math.PI * 2); gc.stroke();
      mark(c.mark, cx, cy - R * 0.2, R * 0.36, markCol, field);
      block(word, 1, f, cx, cy + R * 0.42, R * 0.2, R * 1.3, ink);
    } else if (c.style === 'blade' || c.style === 'banner') { // a tall sign: the mark, then the word down it
      if (c.style === 'blade') frame(x, y, w, h, ink, w * 0.035);
      else { rect(gc, ink, x, y, w, h * 0.04); rect(gc, ink, x, y + h * 0.92, w, h * 0.08); }
      mark(c.mark, x + w / 2, y + w * 0.6, w * 0.32, markCol, field);
      const t0 = y + w * 1.12, t1 = y + h - (c.style === 'blade' ? w * 0.2 : h * 0.1), chars = [...word.replace(/\s+/g, ' ')];
      if (chars.length <= 6) { // stacked letters
        const step = (t1 - t0) / chars.length, sz = fit(chars, f, Math.min(w * 0.6, step * 0.9), w * 0.7);
        chars.forEach((ch, i) => ch !== ' ' && text(ch, f, sz, x + w / 2, t0 + step * (i + 0.5), ink));
      } else { // the word turned to read upwards
        gc.save(); gc.translate(x + w / 2, (t0 + t1) / 2); gc.rotate(-Math.PI / 2);
        text(word, f, fit([word], f, w * 0.56, t1 - t0), 0, 0, ink);
        gc.restore();
      }
    } else { // letters, crown: the strokes alone, in the field colour, the symbol in ink
      const sp = c.style === 'crown' ? 0.06 : 0.02, sz = fit([word], f, h * 0.66, w - h * 1.15, sp), gap = h * 0.15;
      gc.font = font(f, sz); gc.letterSpacing = `${(sz * sp).toFixed(2)}px`;
      const tw = gc.measureText(word).width, x0 = x + (w - (h * 0.84 + gap + tw)) / 2;
      gc.letterSpacing = '0px';
      mark(c.mark, x0 + h * 0.42, y + h / 2, h * 0.42, field, ink, true);
      text(word, f, sz, x0 + h * 0.84 + gap, y + h / 2, field, { cut: true, spacing: sp, left: true });
    }
  }
  const rgb = gc.getImageData(0, 0, S, S).data, a = ga.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = rgb[i]; out[i + 1] = rgb[i + 1]; out[i + 2] = rgb[i + 2]; out[i + 3] = a[i]; }
  let b64 = '';
  for (let i = 0; i < out.length; i += 0x8000) b64 += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
  b64 = btoa(b64);
  if (!sheet) return { b64 };

  // the picture sheets: 5 x 6 tiles a page, each sign over a checkerboard (its alpha shows), the name and what it is under it
  const P = canvas(S, S);
  P.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(out.buffer), S, S), 0, 0);
  const at = new Map(cells.flatMap((c) => c.ids.map((id) => [id, c.rect.map((v) => v * k)])));
  const TW = 360, TH = 250, cols = 5, rows = 6, pages = [];
  for (let p = 0; p * cols * rows < sheet.length; p++) {
    const items = sheet.slice(p * cols * rows, (p + 1) * cols * rows), pc = canvas(TW * cols, TH * rows + 40), g = pc.getContext('2d');
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, pc.width, pc.height);
    g.fillStyle = '#222'; g.font = '700 20px "Helvetica Neue", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`${title}: page ${p + 1} of ${Math.ceil(sheet.length / (cols * rows))}`, 16, 20);
    items.forEach((it, i) => {
      const ox = (i % cols) * TW, oy = 40 + Math.floor(i / cols) * TH, bx = ox + 10, by = oy + 8, bw = TW - 20, bh = 170;
      for (let yy = 0; yy < bh; yy += 10) for (let xx = 0; xx < bw; xx += 10) { g.fillStyle = (xx + yy) % 20 ? '#c8c8c8' : '#9a9a9a'; g.fillRect(bx + xx, by + yy, Math.min(10, bw - xx), Math.min(10, bh - yy)); }
      const rs = it.cells.map((id) => at.get(id)), gap = 10, sumH = rs.reduce((s, r) => s + r[3], 0) + gap * (rs.length - 1);
      const sc = Math.min(bw * 0.94 / Math.max(...rs.map((r) => r[2])), bh * 0.92 / sumH, 2.5);
      let yy = by + (bh - sumH * sc) / 2;
      g.imageSmoothingQuality = 'high';
      for (const r of rs) { g.drawImage(P, r[0], r[1], r[2], r[3], bx + (bw - r[2] * sc) / 2, yy, r[2] * sc, r[3] * sc); yy += (r[3] + gap) * sc; }
      g.fillStyle = '#111'; g.font = '700 15px "Helvetica Neue", sans-serif'; g.fillText(it.title, bx, by + bh + 22, bw);
      g.fillStyle = '#555'; g.font = '13px "Helvetica Neue", sans-serif'; g.fillText(it.note, bx, by + bh + 44, bw);
    });
    pages.push(pc.toDataURL('image/png'));
  }
  return { b64, pages };
}

// ------------------------------------------------------------------ main
/** Draw, compress and write a city's atlas. opts: { city, out, sheet, rdo } -> { files: { name: bytes }, cells, scale, sheets } */
export async function signAtlas(opts) {
  const city = opts.city;
  const names = JSON.parse(await fs.readFile(path.join(ROOT, `samples/${city}-drive/names.json`), 'utf8'));
  const out = path.resolve(opts.out || path.join(ROOT, `samples/public/${city}/signs/`));
  const cells = signCells(names), scale = pack(cells);
  const brands = brandsOf(names);
  const sheet = [
    ...brands.map((b) => ({ cells: [`brand:${b.id}`], title: b.name, note: `${b.id} · ${b.kind} · ${b.scope}${b.livery ? ' · van livery' : ''} · ${b.sign}` })),
    ...names.places.map((p) => ({ cells: [`crown:${p.id}`, `board:${p.id}`], title: p.name, note: `${p.id} · ${p.kind}${p.brand ? ` · ${p.brand}` : ''}${p.landmark ? ` · landmark ${p.landmark}` : ''}` })),
  ], title = `${city}: invented names and marks (${brands.length} brands, ${names.places.length} places)`;

  const browser = await launchChrome();
  const result = { files: {}, cells: cells.length, scale, sheets: [] };
  try {
    const page = await browser.newPage();
    await page.route('http://atlas.local/**', (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>sign atlas</title>' });
      if (p !== '/src/world/Marks.js') return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: 'text/javascript', path: path.join(ROOT, p) });
    });
    await page.goto('http://atlas.local/');
    const index = {};
    for (const [tier, S] of [['desktop', 2048], ['phone', 1024]]) {
      const r = await page.evaluate(drawInPage, { cells, S, fonts: FONTS, sheet: tier === 'desktop' && opts.sheet ? sheet : null, title });
      const data = new Uint8Array(Buffer.from(r.b64, 'base64'));
      const { buf, psnr } = await encodeKtx2({ data, width: S, height: S }, { codec: 'uastc', srgb: true, alpha: true, clamp: true, uastcLevel: 2, rdo: opts.rdo ?? 1 });
      const file = `signs-${S}.ktx2`;
      await fs.mkdir(out, { recursive: true });
      await fs.writeFile(path.join(out, file), buf);
      result.files[file] = { bytes: buf.length, psnr };
      index[tier] = file;
      for (const [i, url] of (r.pages || []).entries()) {
        const f = `${opts.sheet}-${i + 1}.png`;
        await fs.mkdir(path.dirname(path.resolve(f)), { recursive: true });
        await fs.writeFile(f, Buffer.from(url.split(',')[1], 'base64'));
        result.sheets.push(f);
      }
    }
    const uv = ([x, y, w, h]) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048].map((v) => +v.toFixed(5));
    const json = {
      about: `Sign atlas of ${city}: the invented words and marks of samples/${city}-drive/names.json, drawn by tools/sign-atlas.mjs. Not placed in the world yet.`,
      files: index,
      uv: '[u0, v0, u1, v1] in three.js UVs (v up from the bottom of the picture), the same in both files',
      alpha: 'RGB is the sign by day; A its shape: 1 over a board, 0 outside a disc and around the strokes of crowns and channel letters',
      cells: Object.fromEntries(cells.flatMap((c) => c.ids.map((id) => [id, uv(c.rect)])).sort(([a], [b]) => a.localeCompare(b))),
    };
    await fs.writeFile(path.join(out, 'signs.json'), JSON.stringify(json, null, 1) + '\n');
  } finally { await browser.close(); }
  return result;
}

runCli(import.meta.url, 'tools/sign-atlas.mjs', "draw a city's invented signs into its sign atlas", SPEC, async (o) => {
  const r = await signAtlas(o);
  console.log(`sign-atlas ${o.city}: ${r.cells} cells at scale ${r.scale.toFixed(3)}`);
  for (const [f, { bytes, psnr }] of Object.entries(r.files)) console.log(`  ${f}  ${(bytes / 1024).toFixed(0)} KB  PSNR ${psnr} dB`);
  for (const s of r.sheets) console.log(`  sheet ${s}`);
});
