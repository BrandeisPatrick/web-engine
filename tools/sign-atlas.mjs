#!/usr/bin/env node
// Sign atlas: a city's invented names and logos (names.json and logos.js in its page folder, the national brands' in
// samples/shared/brands/) drawn at build time
// into one picture per tier, desktop 2048 x 2048 and phones 1024 x 1024 (--phone), with an index of where each sign
// is. The game places them (src/world/Signs.js). --format webp (the default): the colour as a lossy WebP (--quality)
// and the alpha as a lossless one (a canvas keeps no colour under alpha 0, so they are two opaque pictures), which the
// browser decodes itself; --format ktx2: Basis UASTC + Zstandard, sRGB, mips (tools/compress-textures.mjs's encoder),
// for a page that loads the Basis transcoder anyway (Miami). A rebuild keeps the city's present format and quality.
//
//   node tools/sign-atlas.mjs [--city atlanta] [--out samples/public/<city>/signs/] [--format webp] [--quality 0.8]
//     [--phone 1024] [--sheet <prefix>] [--rdo 1]
//
// Writes signs-2048.webp, signs-2048-a.webp, signs-1024.webp, signs-1024-a.webp (or signs-2048.ktx2, signs-1024.ktx2;
// the other format's files go) and signs.json: files { desktop, phone } (a KTX2, or [colour, alpha]), cells { 'brand:<id>' (its logo on its sign shape),
// 'canopy:<id>' (a fuel brand's canopy fascia), 'flag:<id>' (a blade brand's lockup on a square projecting sign),
// 'front:<id>' (a blade, disc or pylon brand's sign band over its shop),
// 'neon:<id>' (a neon brand's logo traced as tubes: wide, a flag or round, by its sign), 'neonv:<id>' (a neon blade
// brand's word in tubes, a letter a row, in its accent colour inside a border of its field's: a tall blade), 'crown:<place id>' (the
// place's logo as cut-out letters, for the top of a tower), 'board:<place id>' (its full name on a board) -> [u0, v0,
// u1, v1] }, a wide neon cell's letter spans (`neon`), and what the game reads of each brand and place (`brands`,
// `places`: src/world/Signs.js places the signs), three.js UVs (v up from the bottom of
// the picture), the same in every file. RGB is the sign by day; A is its shape: 1 over a board, 0 outside a disc sign
// and around a crown's or channel letters' strokes (the letters' colour lies under them, so filtering adds no fringe).
// Cells sit on an 8 px grid at 2048 (4 at 1024, one Basis block) with an 8 px gutter of the cell's own colour; equal
// signs share a cell. --sheet writes <prefix>-<n>.png: every brand and place with its name, for a person to look at
// once per city.
//
// Each sign shape takes the lockup that suits it: side by side on a fascia band, a board, channel letters and a
// crown; the larger of side by side and stacked on a lightbox; stacked over tenant panels (a fuel brand's prices) on a
// pylon; the emblem or the stacked lockup on a disc; the mark over the name on a blade and a banner.
//
// Drawing needs a canvas with fonts: the tool opens the installed Chrome (launchChrome of the browser tests) on a blank
// page served from memory (no server, no port) and draws there with tools/logo-draw.mjs. Letters depend on the
// machine's fonts (logo-draw's FACES: macOS has every one); rerun it on the same kind of machine to keep the look.
//   export SIGNS, NO_SHOP, isShop(brand), readNames(city), brandsOf(names, logos), placeLogo(place, brands, logos), signCells(names, logos),
//   signAtlas(opts)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIVERIES } from '../src/world/Liveries.js';
import { loadCity } from './map/cities.mjs';
import { encodeKtx2 } from './compress-textures.mjs';
import { launchChrome } from './checks/lib.mjs';
import { runCli } from './cli.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Sign shapes a brand may use: [width, height] of its cell in pixels at 2048 before the fit scale. */
export const SIGNS = { band: [384, 64], box: [256, 96], pylon: [112, 256], disc: [144, 144], blade: [80, 256], letters: [384, 80], banner: [112, 256] };
const OTHER_SIGNS = { crown: [448, 80], board: [448, 72], canopy: [448, 44], flag: [160, 192] };
/** A neon brand's tube sign, by the shape of its own sign: wide over a shop front, a flag on a blade, round on a disc. */
const NEON = { wide: [448, 96], flag: [176, 208], disc: [176, 176], tall: [96, 384] };
const neonShape = (sign) => (sign === 'blade' ? 'flag' : sign === 'disc' ? 'disc' : 'wide');
/** Sign shapes that go on a shop front's sign band and on a projecting sign (src/world/Signs.js). */
const OFF_FRONT = new Set(['blade', 'disc', 'pylon']); // sign shapes that are not a band: their brand's band is a cell of its own
/** Kinds with no shop front of their own: their signs are on towers, stadiums, stations, screens and vans. */
export const NO_SHOP = new Set(['fuel', 'car maker', 'airline', 'soft drinks', 'beer', 'power company', 'paper company', 'cable and internet', 'transit',
  'coach line', 'insurance', 'football team', 'soccer team', 'basketball team', 'stadium', 'arena']);
/** A brand with a shop front of its own (not a van livery, not a hanging banner, not a shop of a modelled street, whose boards ask for it): what the game deals to the shops. */
export const isShop = (b) => !b.livery && !b.street && !NO_SHOP.has(b.kind) && b.sign !== 'banner';

export const SPEC = {
  city: { type: 'string', def: 'atlanta', help: "the city's map id: reads names.json and logos.js in its folder (samples/<page>/) and the national brands' in samples/shared/brands/" },
  out: { type: 'string', help: 'output folder (default samples/public/<city>/signs/)' },
  sheet: { type: 'string', help: 'also write picture sheets <prefix>-<n>.png of every brand and place' },
  format: { type: 'string', help: "'webp': the colour (lossy) and the alpha (lossless) as WebPs the browser decodes; 'ktx2': Basis UASTC, for a page that loads the Basis transcoder anyway (default: the city's present atlas's, else webp)" },
  quality: { type: 'number', help: "the WebP colour's quality (0 to 1; default: the city's present atlas's, else 0.8)" },
  phone: { type: 'number', def: 1024, help: "the phones' atlas size (px; the desktop's is 2048)" },
  rdo: { type: 'number', def: 1, help: 'UASTC rate-distortion lambda (0 = off; higher = smaller, softer)' },
};

const SHARED = path.join(ROOT, 'samples/shared/brands/');
const readFolder = async (dir) => ({ names: JSON.parse(await fs.readFile(path.join(dir, 'names.json'), 'utf8')), logos: await import(pathToFileURL(path.join(dir, 'logos.js')).href) });
/**
 * A city's names.json and logo recipes, the national brands of samples/shared/brands/ (the same chains in every city)
 * merged in: { names, logos: { BRANDS, PLACES }, shared: Set of the national brands' ids }. `city` is a map city's id
 * (its folder comes from its city.manifest.json); 'shared' reads the national brands alone.
 */
export async function readNames(city) {
  const nat = await readFolder(SHARED), shared = new Set(nat.names.brands.map((b) => b.id));
  if (city === 'shared') return { names: { ...nat.names, places: [] }, logos: { BRANDS: nat.logos.BRANDS, PLACES: {} }, shared };
  const own = await readFolder(loadCity(city).dir), all = nat.names.brands;
  return { names: { ...own.names, brands: [...all.filter((b) => !b.livery), ...own.names.brands, ...all.filter((b) => b.livery)] }, logos: { BRANDS: { ...nat.logos.BRANDS, ...own.logos.BRANDS }, PLACES: own.logos.PLACES }, shared };
}

/**
 * The brands, each with its logo. A van livery's brand takes the livery's word, name and colours ([field, ink, mark])
 * and, as its logo, the livery's plain mark (src/world/Marks.js) beside its name: the sign matches the van.
 */
export function brandsOf(names, logos) {
  return names.brands.map((b) => {
    const l = b.livery && LIVERIES.find((v) => v.id === b.livery);
    if (!l) return { ...b, logo: logos.BRANDS[b.id] };
    const band = l.layout === 'band', cased = l.lines[0] !== l.lines[0].toUpperCase();
    return { ...b, word: l.lines[0].toUpperCase(), name: l.name, colors: [band ? l.panel : l.paint, l.ink, band ? l.ink : l.accent],
      logo: { kind: 'symbol', look: [l.mark], livery: true, markScale: 1.7, mark: { layers: [{ shape: l.mark, fill: 'accent' }] }, lines: [{ t: l.lines[0], type: l.serif ? 'georgiaBold' : 'helveticaNeueBold', track: cased ? 0 : 0.01 }] } };
  });
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
const title = (s) => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, c) => a + c.toUpperCase());
const cased = (s, how) => (how === 'upper' ? s.toUpperCase() : how === 'lower' ? s.toLowerCase() : how === 'title' ? title(s) : s);
/** `name` after its leading words `lead`, or null when it does not start with them. */
const after = (name, lead) => (norm(name).startsWith(norm(lead) + ' ') ? name.trim().split(/\s+/).slice(norm(lead).split(' ').length).join(' ') : null);

/**
 * A place's two signs: { colors, crown: { logo }, board: { logo, tail } }. Its brand's logo when it has one (the
 * brand's lettering as drawn when the crown says the brand's word, else the brand's mark and typeface on the place's
 * words), or its own recipe's style set on its name; a board is the logo and, after a divider, the rest of the name.
 */
export function placeLogo(p, brands, logos) {
  const b = p.brand && brands.find((x) => x.id === p.brand), R = b ? b.logo : logos.PLACES[p.id];
  if (!R) return null;
  const colors = b ? (p.reverse ? [b.colors[1], b.colors[0], ...b.colors.slice(2)] : b.colors) : p.colors;
  const l0 = b ? R.lines[0] : R.style, how = b ? (l0.t === l0.t.toUpperCase() ? 'upper' : l0.t === l0.t.toLowerCase() ? 'lower' : 'title') : l0.case;
  const plain = b ? { type: l0.type, track: l0.track, slant: l0.slant, sq: l0.sq, fill: l0.fill } : l0;
  const set = (t) => ({ ...R, stack: undefined, lines: [{ ...plain, t: cased(t, how) }] });
  const own = b && norm(b.word).startsWith(norm(p.short)), lead = b ? b.word : p.short, rest = after(p.name, lead);
  return { colors, crown: { logo: own ? R : set(p.short) }, board: rest != null ? { logo: b ? R : set(p.short), tail: rest } : { logo: set(p.name), tail: '' } };
}

/** Every sign of a city: { ids, style, logo, tail, colors, tag, fuel, size: [w, h] at 2048 }, equal ones once (ids: all of them). */
export function signCells(names, logos) {
  const brands = brandsOf(names, logos);
  const all = [
    ...brands.flatMap((b) => [{ id: `brand:${b.id}`, style: b.sign, logo: b.logo, colors: b.colors, tag: b.tag, fuel: b.kind === 'fuel' ? b.id : undefined, size: SIGNS[b.sign] },
      ...(b.kind === 'fuel' ? [{ id: `canopy:${b.id}`, style: 'canopy', logo: b.logo, colors: b.colors, size: OTHER_SIGNS.canopy }] : []),
      ...(b.sign === 'blade' ? [{ id: `flag:${b.id}`, style: 'flag', logo: b.logo, colors: b.colors, size: OTHER_SIGNS.flag }] : []),
      ...(OFF_FRONT.has(b.sign) ? [{ id: `front:${b.id}`, style: 'band', logo: b.logo, colors: b.colors, size: SIGNS.band }] : []), // its sign band over the shop
      ...(b.neon ? [{ id: `neon:${b.id}`, style: 'neon', shape: neonShape(b.sign), logo: b.logo, colors: b.colors, size: NEON[neonShape(b.sign)] }] : []),
      ...(b.neon && b.sign === 'blade' ? [{ id: `neonv:${b.id}`, style: 'neon', shape: 'tall', word: b.word, logo: b.logo, colors: b.colors, size: NEON.tall }] : [])]),
    ...names.places.flatMap((p) => { const L = placeLogo(p, brands, logos); return ['crown', 'board'].map((style) => ({ id: `${style}:${p.id}`, style, ...L[style], colors: L.colors, size: OTHER_SIGNS[style] })); }),
  ];
  const by = new Map();
  for (const { id, ...c } of all) {
    const key = JSON.stringify(c);
    if (by.has(key)) by.get(key).ids.push(id); else by.set(key, { ...c, ids: [id] });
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
/* global document, btoa, createImageBitmap, fetch */
async function drawInPage({ cells, S, sheet, title, webp }) {
  const { drawLogo, FACES } = await import('/tools/logo-draw.mjs');
  for (const f of Object.values(FACES)) await document.fonts.load(f.replace('{s}', '20'));
  const k = S / 2048, canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const C = canvas(S, S), A = canvas(S, S), gc = C.getContext('2d'), ga = A.getContext('2d');
  gc.fillStyle = ga.fillStyle = '#000'; gc.fillRect(0, 0, S, S); ga.fillRect(0, 0, S, S); // both opaque (a WebP keeps them exact)
  const label = (g, s, face, px, x, y, col, align = 'center', track = 0) => { g.font = FACES[face].replace('{s}', px.toFixed(2)); g.letterSpacing = `${(px * track).toFixed(2)}px`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y + px * 0.04); g.letterSpacing = '0px'; };
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const segs = {};
  /**
   * A neon cell: the logo laid out for its shape, then every edge of its shapes traced as a tube (a stroke thinner than
   * a tube becomes one tube along it). RGB: the tube's colour (each tube the colour of the shape it outlines, made a
   * light's: full value; a dark ink takes the brand's field colour or a warm white), spread past the tubes so filtering
   * adds no fringe; A: the tube, its cross-section (1 on the axis, about 0.55 at the wall, 0 beside it). A wide cell
   * records its letters' spans (columns with no tube between them) for a dead letter.
   */
  const neon = (c, x, y, w, h, col, L) => {
    const layer = canvas(w, h), g = layer.getContext('2d');
    if (c.shape === 'tall') { // a blade's word, a letter a row (a long one: its first word), thin strokes: one tube each
      const full = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), m = Math.max(...v, 1); return `rgb(${v.map((x) => Math.round(x * 255 / m)).join(',')})`; };
      const word = c.word.replace(/\s+/g, '').length > 9 ? c.word.split(/\s+/)[0] : c.word, rows = [...word], step = (h - w * 0.4) / rows.length;
      g.strokeStyle = full(col.field); g.lineWidth = w * 0.025; g.beginPath(); g.roundRect(w * 0.07, w * 0.07, w * 0.86, h - w * 0.14, w * 0.14); g.stroke();
      rows.forEach((ch, i) => label(g, ch, 'helveticaNeueMedium', Math.min(w * 0.6, step * 0.9), w / 2, w * 0.2 + step * (i + 0.5), full(col.accent)));
    } else if (c.shape === 'wide') drawLogo(g, L, [h * 0.22, h * 0.14, w - h * 0.44, h * 0.72], col, { mode: 'h' });
    else if (c.shape === 'disc' && !L.mark?.named) { const R = Math.min(w, h) / 2; g.strokeStyle = col.accent; g.lineWidth = R * 0.07; g.beginPath(); g.arc(w / 2, h / 2, R * 0.86, 0, Math.PI * 2); g.stroke(); drawLogo(g, { ...L, markV: 2.6 }, [w / 2 - R * 0.64, h / 2 - R * 0.56, R * 1.28, R * 1.12], col, { mode: 'v' }); }
    else drawLogo(g, L, [w * 0.1, h * 0.1, w * 0.8, h * 0.8], col, { mode: L.mark?.named ? 'mark' : 'v' });
    const src = g.getImageData(0, 0, w, h).data, N = w * h, ins = new Uint8Array(N);
    for (let i = 0; i < N; i++) ins[i] = src[i * 4 + 3] > 127 ? 1 : 0;
    const hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    const lum = (r, gg, b) => (0.3 * r + 0.59 * gg + 0.11 * b) / 255, field = hex(col.field);
    const light = (r, gg, b) => { // a tube's colour: full value, a little more saturation; dark ink -> the field colour or warm white
      if (lum(r, gg, b) < 0.22) [r, gg, b] = Math.max(...field) - Math.min(...field) > 60 && lum(...field) > 0.2 ? field : [255, 236, 205];
      const m = Math.max(r, gg, b, 1), lo = Math.min(r, gg, b) / m;
      return lo > 0.82 ? [255, 244, 226] : [r, gg, b].map((v) => Math.round(255 * Math.max(0, (v / m - lo * 0.15) / (1 - lo * 0.15))));
    };
    const hw = Math.max(1.1, c.shape === 'tall' ? w * 0.028 : h * (c.shape === 'wide' ? 0.021 : 0.016)), R = Math.ceil(hw + 1.5), out = new ImageData(w, h), alpha = new ImageData(w, h);
    let sr = 0, sg = 0, sb = 0, sn = 0;
    const colMax = new Float32Array(w);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const i = py * w + px, me = ins[i];
      let best = R * R + 1, q = -1;
      for (let dy = -R; dy <= R; dy++) {
        const yy = py + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -R; dx <= R; dx++) {
          const xx = px + dx, d2 = dx * dx + dy * dy; if (xx < 0 || xx >= w || d2 >= best) continue;
          if (ins[yy * w + xx] !== me) { best = d2; q = yy * w + xx; }
        }
      }
      const d = q < 0 ? R + 1 : Math.sqrt(best) - 0.5, cov = Math.min(1, Math.max(0, hw + 0.5 - d)), prof = Math.max(0, 1 - (d / hw) ** 2);
      const from = me ? i : q;
      const [r, gg, b] = from >= 0 ? light(src[from * 4], src[from * 4 + 1], src[from * 4 + 2]) : [0, 0, 0];
      const a = cov * (0.55 + 0.45 * prof);
      out.data.set([r, gg, b, 255], i * 4); alpha.data.set([a * 255, a * 255, a * 255, 255], i * 4);
      if (a > 0.3) { sr += r; sg += gg; sb += b; sn++; }
      colMax[px] = Math.max(colMax[px], a);
    }
    const avg = sn ? [sr / sn, sg / sn, sb / sn].map(Math.round) : [255, 236, 205];
    for (let i = 0; i < N; i++) if (out.data[i * 4] + out.data[i * 4 + 1] + out.data[i * 4 + 2] === 0) out.data.set([...avg, 255], i * 4);
    gc.fillStyle = `rgb(${avg.join(',')})`; gc.fillRect(x - 4 * k, y - 4 * k, w + 8 * k, h + 8 * k);
    gc.putImageData(out, x, y); ga.putImageData(alpha, x, y);
    if (c.shape !== 'wide') return;
    const runs = [];
    for (let px = 0, s0 = -1; px <= w; px++) {
      const on = px < w && colMax[px] > 0.08;
      if (on && s0 < 0) s0 = px; else if (!on && s0 >= 0) { if (runs.length && s0 - runs[runs.length - 1][1] < h * 0.03) runs[runs.length - 1][1] = px; else runs.push([s0, px]); s0 = -1; }
    }
    segs[c.ids[0]] = runs.filter(([a, b]) => b - a > h * 0.12).map(([a, b]) => [+(a / w).toFixed(4), +(b / w).toFixed(4)]);
  };

  for (const c of cells) {
    const [x, y, w, h] = c.rect.map((v) => v * k), cut = c.style === 'letters' || c.style === 'crown', [c0, c1, c2] = c.colors;
    const col = cut ? { ink: c0, field: c1, accent: c2 ?? c0 } : { field: c0, ink: c1, accent: c2 ?? c1 }, L = c.logo;
    if (c.style === 'neon') { neon(c, x, y, w, h, col, L); continue; }
    const layer = canvas(Math.ceil(w), Math.ceil(h)), g = layer.getContext('2d');
    const fill = (colour, bx, by, bw, bh) => { g.fillStyle = colour; g.fillRect(bx, by, bw, bh); };
    /** The lettering turned to read upwards in [bx, by, bw, bh], or stacked across it, whichever is larger. */
    const tall = (bx, by, bw, bh) => {
      const across = L.mark?.named ? 0 : drawLogo(g, { ...L, mark: null }, [bx, by, bw, bh], col, { mode: 'v', dry: true }), up = drawLogo(g, L, [0, 0, bh, bw * 0.62], col, { mode: 'type', dry: true });
      if (across >= up) return drawLogo(g, { ...L, mark: null }, [bx, by, bw, bh], col, { mode: 'v' });
      g.save(); g.translate(bx + bw / 2, by + bh / 2); g.rotate(-Math.PI / 2); drawLogo(g, L, [-bh / 2, -bw * 0.31, bh, bw * 0.62], col, { mode: 'type' }); g.restore();
    };
    if (c.style === 'band' || c.style === 'board') drawLogo(g, L, [h * 0.34, h * 0.17, w - h * 0.68, h * 0.66], col, { mode: 'h', tail: c.tail });
    else if (c.style === 'letters' || c.style === 'crown') drawLogo(g, L, [h * 0.06, h * 0.08, w - h * 0.12, h * 0.84], col, { mode: 'h' });
    else if (c.style === 'box') drawLogo(g, L, [w * 0.07, h * 0.12, w * 0.86, h * 0.76], col, { mode: 'auto' });
    else if (c.style === 'canopy') { fill(col.accent, 0, h * 0.8, w, h * 0.2); drawLogo(g, L, [w * 0.3, h * 0.1, w * 0.4, h * 0.58], col, { mode: 'h' }); } else if (c.style === 'pylon') {
      // the logo's panel, then tenant panels: a fuel brand's three prices, another brand's lines (names.json tag)
      const top = h * 0.46;
      drawLogo(g, L, [w * 0.08, w * 0.08, w * 0.84, top - w * 0.16], col, { mode: 'v' });
      const rows = c.fuel ? ['REGULAR', 'PLUS', 'DIESEL'] : c.tag || [], rh = (h - top) / Math.max(rows.length, c.fuel ? 3 : 2);
      rows.forEach((s, i) => {
        const ry = top + i * rh, base = 289 + hash(c.fuel || '') % 30 + [0, 42, 71][i];
        fill(c.fuel ? '#15171a' : i % 2 ? col.accent : col.ink, 0, ry + rh * 0.04, w, rh * 0.92);
        if (!c.fuel) return label(g, s, 'helveticaNeueCondensedBold', Math.min(rh * 0.44, w * 1.5 / s.length), w / 2, ry + rh / 2, col.field, 'center', 0.04);
        label(g, s, 'helveticaNeueCondensedBold', rh * 0.2, w * 0.08, ry + rh * 0.24, '#fff', 'left', 0.08);
        label(g, `${Math.floor(base / 100)}.${String(base % 100).padStart(2, '0')}`, 'dINCondensedBold', rh * 0.56, w * 0.8, ry + rh * 0.64, i === 2 ? '#7be07b' : '#ffd84a', 'right', 0.04);
        label(g, '9', 'dINCondensedBold', rh * 0.26, w * 0.82, ry + rh * 0.5, i === 2 ? '#7be07b' : '#ffd84a', 'left');
      });
    } else if (c.style === 'disc') {
      const R = Math.min(w, h) / 2;
      if (L.mark?.named) drawLogo(g, L, [w / 2 - R * 0.93, h / 2 - R * 0.93, R * 1.86, R * 1.86], col, { mode: 'mark' });
      else { g.strokeStyle = col.accent; g.lineWidth = R * 0.05; g.beginPath(); g.arc(w / 2, h / 2, R * 0.9, 0, Math.PI * 2); g.stroke(); drawLogo(g, { ...L, markV: 2.6 }, [w / 2 - R * 0.68, h / 2 - R * 0.6, R * 1.36, R * 1.2], col, { mode: 'v' }); }
    } else if (c.style === 'flag') drawLogo(g, L, [w * 0.1, h * 0.1, w * 0.8, h * 0.8], col, { mode: L.mark?.named ? 'mark' : 'v' }); // a blade brand on a square projecting sign
    else { // blade, banner: the mark over the name
      const m = L.mark && !L.mark.named ? w * (c.style === 'banner' ? 0.66 : 0.74) : 0, ban = c.style === 'banner', e = ban ? h * 0.035 : 0;
      if (ban) { fill(col.accent, 0, 0, w, e); fill(col.accent, 0, h - e * 1.6, w, e * 1.6); }
      if (L.mark?.named) { drawLogo(g, L, [w * 0.06, w * 0.1 + e, w * 0.88, w * 0.88], col, { mode: 'mark' }); tall(w * 0.1, w * 1.06 + e, w * 0.8, h - w * 1.2 - e * 2.6); } else {
        if (m) drawLogo(g, L, [(w - m) / 2, w * 0.16 + e, m, m], col, { mode: 'mark' });
        tall(w * 0.1, (m ? m + w * 0.3 : w * 0.16) + e, w * 0.8, h - (m ? m + w * 0.46 : w * 0.32) - e * 2.6);
      }
    }
    // the cell: its colour under everything (the gutter too), the layer over it; alpha: the board, the disc or the layer's own shape
    gc.fillStyle = cut ? col.ink : col.field; gc.fillRect(x - 4 * k, y - 4 * k, w + 8 * k, h + 8 * k);
    gc.drawImage(layer, x, y);
    ga.fillStyle = '#fff';
    if (cut) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, layer.width, layer.height); ga.drawImage(layer, x, y); } else if (c.style === 'disc') { ga.beginPath(); ga.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2 * 0.98, 0, Math.PI * 2); ga.fill(); } else ga.fillRect(x, y, w, h);
  }
  const rgb = gc.getImageData(0, 0, S, S).data, a = ga.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = rgb[i]; out[i + 1] = rgb[i + 1]; out[i + 2] = rgb[i + 2]; out[i + 3] = a[i]; }
  let res = { segs };
  if (webp) {
    // the colour and the alpha as two opaque WebPs (a canvas keeps no colour under alpha 0), the colour's PSNR as the
    // browser decodes it
    const files = [C.toDataURL('image/webp', webp), A.toDataURL('image/webp', 1)], got = canvas(S, S).getContext('2d');
    got.drawImage(await createImageBitmap(await (await fetch(files[0])).blob()), 0, 0);
    const d = got.getImageData(0, 0, S, S).data;
    let e = 0;
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) e += (d[i + c] - rgb[i + c]) ** 2;
    res = { segs, webp: files.map((u) => u.split(',')[1]), psnr: +(10 * Math.log10(255 * 255 / (e / (S * S * 3)))).toFixed(1) };
  } else {
    let b64 = '';
    for (let i = 0; i < out.length; i += 0x8000) b64 += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    res.b64 = btoa(b64);
  }
  if (!sheet) return res;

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
      for (let yy = 0; yy < bh; yy += 10) for (let xx = 0; xx < bw; xx += 10) { g.fillStyle = it.dark ? ((xx + yy) % 20 ? '#3b4048' : '#2c3037') : (xx + yy) % 20 ? '#c8c8c8' : '#9a9a9a'; g.fillRect(bx + xx, by + yy, Math.min(10, bw - xx), Math.min(10, bh - yy)); }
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
  return { ...res, pages };
}

// ------------------------------------------------------------------ main
/** Draw, compress and write a city's atlas. opts: { city, out, sheet, rdo } -> { files: { name: bytes }, cells, scale, sheets } */
export async function signAtlas(opts) {
  const city = opts.city;
  const { names, logos } = await readNames(city);
  const out = path.resolve(opts.out || path.join(ROOT, `samples/public/${city}/signs/`));
  const cells = signCells(names, logos), scale = pack(cells);
  const brands = brandsOf(names, logos);
  const light = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 150; // light cut-out letters: shown on a dark backdrop
  const sheet = [
    ...brands.map((b) => ({ cells: [`brand:${b.id}`, ...(b.kind === 'fuel' ? [`canopy:${b.id}`] : []), ...(b.sign === 'blade' ? [`flag:${b.id}`] : []), ...(OFF_FRONT.has(b.sign) ? [`front:${b.id}`] : []), ...(b.neon ? [`neon:${b.id}`] : []), ...(b.neon && b.sign === 'blade' ? [`neonv:${b.id}`] : [])], dark: b.sign === 'letters' && light(b.colors[0]), title: b.name, note: `${b.id} · ${b.kind} · ${b.scope} · ${b.livery ? 'van livery' : b.logo.kind} · ${b.sign}` })),
    ...names.places.map((p) => ({ cells: [`crown:${p.id}`, `board:${p.id}`], dark: light(placeLogo(p, brands, logos).colors[0]), title: p.name, note: `${p.id} · ${p.kind}${p.brand ? ` · ${p.brand}` : ` · ${logos.PLACES[p.id].kind}`}${p.landmark ? ` · landmark ${p.landmark}` : ''}` })),
  ], title = `${city}: invented names and logos (${brands.length} brands, ${names.places.length} places)`;

  const browser = await launchChrome();
  const result = { files: {}, cells: cells.length, scale, sheets: [] };
  try {
    const page = await browser.newPage();
    await page.route('http://atlas.local/**', (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>sign atlas</title>' });
      if (p !== '/src/world/Marks.js' && p !== '/tools/logo-draw.mjs') return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: 'text/javascript', path: path.join(ROOT, p) });
    });
    await page.goto('http://atlas.local/');
    const index = {};
    let segs = {};
    // a rebuild keeps the city's present format and quality (Miami: KTX2, its page loads the Basis transcoder anyway;
    // Chicago: 0.6, its page's download budget) unless a flag says otherwise
    const now = await fs.readFile(path.join(out, 'signs.json'), 'utf8').then(JSON.parse, () => null);
    const webp = (opts.format ?? (typeof now?.files?.desktop === 'string' ? 'ktx2' : 'webp')) === 'webp', quality = opts.quality ?? now?.quality ?? 0.8;
    await fs.mkdir(out, { recursive: true });
    for (const name of await fs.readdir(out)) if (/^signs-\d+(-a)?\.(ktx2|webp)$/.test(name)) await fs.rm(path.join(out, name)); // the other format's
    for (const [tier, S] of [['desktop', 2048], ['phone', opts.phone ?? 1024]]) {
      const r = await page.evaluate(drawInPage, { cells, S, sheet: tier === 'desktop' && opts.sheet ? sheet : null, title, webp: webp ? quality : 0 });
      if (tier === 'desktop') segs = r.segs;
      const write = async (file, buf, psnr) => { await fs.writeFile(path.join(out, file), buf); result.files[file] = { bytes: buf.length, psnr }; return file; };
      if (webp) index[tier] = [await write(`signs-${S}.webp`, Buffer.from(r.webp[0], 'base64'), r.psnr), await write(`signs-${S}-a.webp`, Buffer.from(r.webp[1], 'base64'), 'lossless')];
      else {
        const { buf, psnr } = await encodeKtx2({ data: new Uint8Array(Buffer.from(r.b64, 'base64')), width: S, height: S }, { codec: 'uastc', srgb: true, alpha: true, clamp: true, uastcLevel: 2, rdo: opts.rdo ?? 1 });
        index[tier] = await write(`signs-${S}.ktx2`, buf, psnr);
      }
      for (const [i, url] of (r.pages || []).entries()) {
        const f = `${opts.sheet}-${i + 1}.png`;
        await fs.mkdir(path.dirname(path.resolve(f)), { recursive: true });
        await fs.writeFile(f, Buffer.from(url.split(',')[1], 'base64'));
        result.sheets.push(f);
      }
    }
    const uv = ([x, y, w, h]) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048].map((v) => +v.toFixed(5));
    const json = {
      about: `Sign atlas of ${city}: the invented names and logos of the city's names.json and logos.js and the national brands' (samples/shared/brands/), drawn by tools/sign-atlas.mjs; src/world/Signs.js places them.`,
      files: index, // per tier: a KTX2 (RGBA), or [colour, alpha] WebPs
      ...(webp && { quality }), // the colour WebP's
      uv: '[u0, v0, u1, v1] in three.js UVs (v up from the bottom of the picture), the same in every file',
      alpha: "RGB is the sign by day; A its shape: 1 over a board, 0 outside a disc and around the strokes of crowns and channel letters; a neon cell's A is its tubes' cross-section",
      cells: Object.fromEntries(cells.flatMap((c) => c.ids.map((id) => [id, uv(c.rect)])).sort(([a], [b]) => a.localeCompare(b))),
      neon: segs, // a wide neon cell's letters: [u0, u1] spans of the cell's width
      // what the game reads: each brand's kind, scope, sign shape, colours, shop, neon and ad flags; each place's map records
      brands: brands.map((b) => ({ id: b.id, kind: b.kind, scope: b.scope, sign: b.sign, colors: b.colors, ...(isShop(b) && { shop: true }), ...(b.neon && { neon: true }), ...(b.ad && { ad: true }), ...(b.livery && { livery: b.livery }) })),
      places: names.places.map((p) => ({ id: p.id, kind: p.kind, records: p.records, ...(p.landmark && { landmark: p.landmark }) })),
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
