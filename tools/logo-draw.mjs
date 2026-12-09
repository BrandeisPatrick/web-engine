// Logo drawing: an invented company's or place's logo, drawn on a 2D canvas from a recipe (a city's
// samples/<city>-drive/logos.js). A logo is a mark (a symbol, monogram or emblem made of its own vector paths, letters
// and lettering on a circle) and lettering (one typeface per brand, then worked on: tracking, slant, squeeze, small
// caps, two tones, a letter replaced by a shape, kerned pairs, outlines, shadows, cuts, rules, swashes, plates), set
// side by side, stacked, or the mark alone. Used at build time by tools/sign-atlas.mjs (in Chrome: it needs a canvas
// and the machine's fonts); the recipes use its path helpers, and the name check reads FACES and faceClass in Node.
//
//   FACES                                     typefaces: key -> CSS font with {s} for the size in pixels
//   faceClass(key)                            'script' | 'serif' | 'slab' | 'sans'
//   circ, ring, poly, star, rrect, arcBand    SVG path strings for recipes (a 100 x 100 box, y down)
//   drawLogo(g, logo, [x, y, w, h], colours, { mode, tail, dry })
//       mode 'h' (mark beside the lettering), 'v' (stacked: the mark over logo.stack or logo.lines), 'auto' (the
//       larger of the two), 'mark', 'type'; tail: words set after a divider (a place's name after its brand's logo);
//       colours { ink, accent, field }: a layer's or line's fill is one of them or 'cut' (erased: the wall or the
//       sign's field shows through)
//
// A recipe: { kind, look, mark: { ar, named, layers: [{ d, fill, rule, stroke } | { t, x, y, s, type, fill, track }
// | { arc, r, s, type, fill, track, bottom } | { shape (a Marks.js name), fill }] }, lines: [{ t, type, size, track,
// slant, sq, caps, tone, swap, dots, kern, fx, fit }], stack: lines for the stacked lockup, markScale, markV, gap, grow }.
import { drawMark } from '../src/world/Marks.js';

const ps = (...names) => Object.fromEntries(names.map((n) => [n[0].toLowerCase() + n.slice(1).replace(/-/g, ''), `{s}px "${n}"`]));
/** Typefaces (macOS system fonts, by PostScript name or family and weight). */
export const FACES = {
  ...ps('HelveticaNeue-CondensedBlack', 'HelveticaNeue-CondensedBold', 'HelveticaNeue-Bold', 'HelveticaNeue-Medium', 'HelveticaNeue-Light', 'HelveticaNeue-BoldItalic',
    'AvenirNext-Heavy', 'AvenirNext-HeavyItalic', 'AvenirNext-Bold', 'AvenirNext-DemiBold', 'AvenirNext-Medium', 'AvenirNext-Regular', 'AvenirNext-UltraLight',
    'AvenirNextCondensed-Heavy', 'AvenirNextCondensed-HeavyItalic', 'AvenirNextCondensed-DemiBold', 'Futura-Medium', 'Futura-Bold', 'Futura-CondensedExtraBold', 'Futura-CondensedMedium',
    'GillSans', 'GillSans-Light', 'GillSans-SemiBold', 'GillSans-Bold', 'GillSans-UltraBold', 'Optima-Regular', 'Optima-Bold', 'Optima-ExtraBlack',
    'Didot', 'Didot-Bold', 'Didot-Italic', 'Baskerville', 'Baskerville-SemiBold', 'Baskerville-Bold', 'Baskerville-BoldItalic', 'Baskerville-SemiBoldItalic',
    'BigCaslon-Medium', 'HoeflerText-Black', 'HoeflerText-Regular', 'HoeflerText-BlackItalic', 'Cochin', 'Cochin-Bold', 'Palatino-Bold', 'Charter-Black',
    'AmericanTypewriter', 'AmericanTypewriter-Bold', 'AmericanTypewriter-CondensedBold', 'Copperplate', 'Copperplate-Bold', 'Copperplate-Light',
    'Impact', 'Arial-Black', 'ArialRoundedMTBold', 'DINAlternate-Bold', 'DINCondensed-Bold', 'Phosphate-Inline', 'Phosphate-Solid',
    'SnellRoundhand-Bold', 'SnellRoundhand-Black', 'BrushScriptMT', 'SignPainter-HouseScript', 'SignPainter-HouseScriptSemibold', 'SavoyeLetPlain', 'Apple-Chancery',
    'MarkerFelt-Wide', 'Noteworthy-Bold', 'ChalkboardSE-Bold', 'Trattatello', 'AcademyEngravedLetPlain', 'Skia-Regular', 'TrebuchetMS-Bold', 'Verdana-Bold', 'Georgia-Bold', 'Georgia-BoldItalic'),
  bodoni: '{s}px "BodoniSvtyTwoITCTT-Book"', bodoniBold: '{s}px "BodoniSvtyTwoITCTT-Bold"', bodoniItalic: '{s}px "BodoniSvtyTwoITCTT-BookIta"', bodoniSC: '{s}px "BodoniSvtyTwoSCITCTT-Book"',
  clarendon: '900 {s}px Superclarendon', clarendonBold: '700 {s}px Superclarendon', clarendonLight: '300 {s}px Superclarendon', rockwell: '700 {s}px Rockwell', rockwellRegular: '400 {s}px Rockwell',
};
/** @param {string} key a FACES key */
export const faceClass = (key) => (/snell|brush|signPainter|savoye|chancery/i.test(key) ? 'script'
  : /clarendon|rockwell|typewriter|copperplate/i.test(key) ? 'slab'
    : /didot|bodoni|baskerville|caslon|hoefler|cochin|palatino|charter|academy|georgia|trattatello/i.test(key) ? 'serif' : 'sans');

// ------------------------------------------------------------------ path helpers (recipes)
const n2 = (v) => +v.toFixed(2);
export const circ = (cx, cy, r) => `M${n2(cx - r)} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** A ring: two circles, filled with rule 'evenodd'. */
export const ring = (cx, cy, r0, r1) => circ(cx, cy, r0) + circ(cx, cy, r1);
export const poly = (pts) => `M${pts.map((p) => `${n2(p[0])} ${n2(p[1])}`).join('L')}Z`;
/** A star or n-gon round (cx, cy): 2n points alternating r0 and r1 (r1 omitted: n points at r0), the first at angle rot (degrees, 0 up). */
export const star = (cx, cy, n, r0, r1, rot = 0) => poly(Array.from({ length: r1 == null ? n : 2 * n }, (_, k) => {
  const a = (rot - 90) * Math.PI / 180 + k * Math.PI * 2 / (r1 == null ? n : 2 * n), q = r1 != null && k % 2 ? r1 : r0;
  return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
}));
export const rrect = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
/** A band of a ring between two angles (degrees, 0 up, clockwise). */
export const arcBand = (cx, cy, r0, r1, a0, a1) => {
  const p = (r, a) => `${n2(cx + r * Math.sin(a * Math.PI / 180))} ${n2(cy - r * Math.cos(a * Math.PI / 180))}`, big = a1 - a0 > 180 ? 1 : 0;
  return `M${p(r0, a0)}A${r0} ${r0} 0 ${big} 1 ${p(r0, a1)}L${p(r1, a1)}A${r1} ${r1} 0 ${big} 0 ${p(r1, a0)}Z`;
};

// ------------------------------------------------------------------ measuring
const REF = 200;
let M = null;
const meter = () => (M ||= new OffscreenCanvas(8, 8).getContext('2d'));
const font = (key, px) => { if (!FACES[key]) throw new Error(`logo-draw: no face ${key}`); return FACES[key].replace('{s}', px.toFixed(2)); };
const paint = (g, role, col) => {
  g.globalCompositeOperation = role === 'cut' ? 'destination-out' : 'source-over';
  g.fillStyle = g.strokeStyle = role === 'cut' ? '#000' : col[role] || role;
};

/** A line's glyphs and ink box in ems: { gl: [{ ch, x, w, sc, sw }], w, asc, desc, cap, xh }. */
function measure(L) {
  const m = meter(), chars = [...L.t], gl = [], sq = L.sq || 1, tr = L.track || 0;
  m.font = font(L.type, REF);
  const W = (s) => m.measureText(s).width / REF, box = (s) => m.measureText(s);
  const cap = box('H').actualBoundingBoxAscent / REF, xh = box('x').actualBoundingBoxAscent / REF;
  let x = 0, asc = 0, desc = 0;
  chars.forEach((ch, i) => {
    const sc = L.caps && i > 0 && chars[i - 1] !== ' ' && !/[ &]/.test(ch) ? L.caps : 1, sw = L.swap?.[i];
    if (i && !sw && !L.swap?.[i - 1]) x += (W(chars[i - 1] + ch) - W(chars[i - 1]) - W(ch)) * sc * sq;
    x += (L.kern?.[i] || 0) * sq;
    const w = (sw ? (sw.h === 'x' ? xh : cap) * (sw.ar ?? 1) + (sw.pad ?? 0.08) : W(ch) * sc) * sq;
    gl.push({ ch, x, w, sc, sw });
    if (sw) asc = Math.max(asc, (sw.h === 'x' ? xh : cap) * (sw.up || 1));
    else if (ch !== ' ') { const b = box(ch); asc = Math.max(asc, b.actualBoundingBoxAscent / REF * sc); desc = Math.max(desc, b.actualBoundingBoxDescent / REF * sc); }
    x += w + tr * sq;
  });
  for (const d of Object.values(L.dots || {})) asc = Math.max(asc, d.y + d.s);
  desc = Math.max(desc, 0);
  const fx = L.fx || {}, out = { gl, w: x - tr * sq, asc, desc, a0: asc, d0: desc, cap, xh, padX: 0 };
  if (fx.under) out.desc = Math.max(desc, (fx.under.hug ? 0 : desc) + (fx.under.gap ?? 0.1) + (fx.under.th ?? 0.08));
  if (fx.over) out.asc = asc + (fx.over.gap ?? 0.1) + (fx.over.th ?? 0.05);
  if (fx.plate) { out.padX = fx.plate.padX ?? 0.3; out.asc += fx.plate.padY ?? 0.22; out.desc += fx.plate.padY ?? 0.22; out.w += 2 * out.padX; }
  return out;
}

// ------------------------------------------------------------------ drawing
/** A mark's layers in the box [x, y, s * ar, s]. */
function drawLayers(g, mark, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  for (const l of mark.layers) for (const turn of l.rep || [0]) {
    paint(g, l.fill || 'ink', col);
    g.save();
    if (turn) { const [px, py] = l.at || [50, 50]; g.translate(px, py); g.rotate(turn * Math.PI / 180); g.translate(-px, -py); }
    if (l.d) {
      const p = new Path2D(l.d);
      if (l.stroke) { g.lineWidth = l.stroke; g.lineCap = l.cap || 'round'; g.lineJoin = l.join || 'round'; g.stroke(p); } else g.fill(p, l.rule || 'nonzero');
    } else if (l.shape) { g.save(); g.translate(50, 50); g.scale(1, -1); drawMark(g, l.shape, 0, 0, 50, 1, g.fillStyle, col.field); g.restore(); } else if (l.arc) {
      g.font = font(l.type, l.s); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const cs = [...l.arc], tr = (l.track || 0) * l.s, ws = cs.map((c) => g.measureText(c).width + tr), tot = ws.reduce((a, b) => a + b, 0) - tr;
      const r = l.r, dir = l.bottom ? -1 : 1, rm = l.bottom ? r - l.s * 0.35 : r + l.s * 0.35; // angles measured at the middle of the letters
      let a = (l.bottom ? Math.PI / 2 : -Math.PI / 2) - dir * tot / rm / 2;
      cs.forEach((c, i) => {
        const half = (ws[i] - tr) / 2 / rm; a += dir * half;
        g.save(); g.translate((l.cx ?? 50) + r * Math.cos(a), (l.cy ?? 50) + r * Math.sin(a)); g.rotate(a + dir * Math.PI / 2); g.fillText(c, 0, 0); g.restore();
        a += dir * (half + tr / rm);
      });
    } else if (l.t) {
      g.font = font(l.type, l.s); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.letterSpacing = `${((l.track || 0) * l.s).toFixed(2)}px`;
      g.save(); g.translate(l.x ?? 50, l.y); g.transform(l.sq || 1, 0, -(l.slant || 0), 1, 0, 0);
      if (l.rot) g.rotate(l.rot * Math.PI / 180);
      if (l.outline) { g.lineWidth = l.outline; g.lineJoin = 'round'; g.strokeText(l.t, (l.track || 0) * l.s / 2, 0); } else g.fillText(l.t, (l.track || 0) * l.s / 2, 0);
      g.restore(); g.letterSpacing = '0px';
    }
    g.restore();
  }
  g.restore(); g.globalCompositeOperation = 'source-over';
}

/** A measured line with its left ink edge at x, baseline y, s pixels an em. */
function drawLine(g, L, m, x, y, s, col) {
  const fx = L.fx || {}, slant = L.slant || 0, sq = L.sq || 1, base = L.fill || 'ink', pl = fx.plate;
  const w = m.w * s, x0 = x + m.padX * s;
  if (pl) {
    const top = y - m.asc * s, h = (m.asc + m.desc) * s, k = pl.shape === 'slant' ? h * 0.22 : 0, r = pl.shape === 'pill' ? h / 2 : pl.shape === 'rect' || pl.shape === 'slant' ? 0 : h * (pl.r ?? 0.18);
    paint(g, pl.fill || 'ink', col);
    g.fill(new Path2D(pl.shape === 'slant' ? poly([[x + k, top], [x + w + k, top], [x + w - k, top + h], [x - k, top + h]]) : rrect(x, top, w, h, Math.min(r, h / 2))));
  }
  const glyphs = (role, dx, dy, stroke) => {
    g.save(); g.translate(x0 + dx * s, y + dy * s); g.transform(1, 0, -slant, 1, 0, 0);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    m.gl.forEach((q, i) => {
      if (q.ch === ' ') return;
      const tone = (L.tone || []).find((t) => i >= t[0] && i < t[1]), ro = role || (tone ? tone[2] : pl ? pl.text || 'cut' : base);
      if (q.sw) {
        if (stroke) return;
        const hh = (q.sw.h === 'x' ? m.xh : m.cap) * (q.sw.up || 1) * s, ww = hh * (q.sw.ar ?? 1) / (q.sw.up || 1);
        const c2 = role ? { ink: col[role], accent: col[role], field: col[role] } : { ...col, ink: col[q.sw.ink || ro] || col.ink };
        drawLayers(g, q.sw, q.x * s + (q.w * s - ww) / 2, -hh + (q.sw.dy || 0) * s, hh, role === 'cut' ? { ink: 'cut', accent: 'cut', field: 'cut' } : c2);
        return;
      }
      paint(g, ro, col);
      g.font = font(tone?.[3] || L.type, s * q.sc);
      g.save(); g.translate(q.x * s, (L.bounce?.[i] || 0) * s); g.scale(sq, 1);
      if (L.tilt?.[i]) g.rotate(L.tilt[i] * Math.PI / 180);
      if (stroke) { g.lineWidth = stroke * s; g.strokeText(q.ch, 0, 0); } else if (tone?.[4]) { g.lineWidth = tone[4] * s; g.strokeText(q.ch, 0, 0); } else g.fillText(q.ch, 0, 0);
      g.restore();
    });
    g.restore(); g.globalCompositeOperation = 'source-over';
  };
  if (fx.shadow) glyphs(fx.shadow[2] || 'accent', fx.shadow[0], fx.shadow[1]);
  if (fx.outline) glyphs(fx.outline[1] || 'accent', 0, 0, fx.outline[0]);
  glyphs(null, 0, 0);
  for (const [i, d] of Object.entries(L.dots || {})) { const q = m.gl[i]; drawLayers(g, d, x0 + (q.x + q.w / 2 + (d.x || 0) - d.s / 2) * s, y - (d.y + d.s) * s, d.s * s, col); }
  if (fx.inline) glyphs(fx.inline[1] || 'cut', 0, 0, fx.inline[0]);
  const bar = (role, bx, by, bw, bh, skew = 0) => { paint(g, role, col); g.fill(new Path2D(poly([[bx + skew, by], [bx + bw + skew, by], [bx + bw - skew, by + bh], [bx - skew, by + bh]]))); };
  for (const c of fx.cuts || []) bar(c[2] || 'cut', x0 - s * 0.2, y - c[0] * s, w + s * 0.4, c[1] * s); // [height above the baseline, thickness]
  if (fx.slash) { // a diagonal cut through the word: [x as a fraction of its width, thickness, lean]
    const [f, th, lean = 0.5] = fx.slash, h = (m.asc + 0.3) * s;
    paint(g, 'cut', col); g.fill(new Path2D(poly([[x0 + w * f + lean * h, y - h], [x0 + w * f + lean * h + th * s, y - h], [x0 + w * f - lean * 0.3 * h + th * s, y + 0.3 * h], [x0 + w * f - lean * 0.3 * h, y + 0.3 * h]])));
  }
  for (const [key, sign] of [['under', 1], ['over', -1]]) {
    const u = fx[key];
    if (!u) continue;
    const th = (u.th ?? (sign > 0 ? 0.08 : 0.05)) * s, gap = (u.gap ?? 0.1) * s, ux = x0 + (u.from ?? 0) * w, uw = ((u.to ?? 1) - (u.from ?? 0)) * w;
    const uy = sign > 0 ? y + (u.hug ? 0 : m.d0) * s + gap : y - m.a0 * s - gap - th;
    const role = u.fill || 'accent';
    if (u.kind === 'swash') { // a tapered stroke that starts thin at the left and swells under the word's end
      paint(g, role, col);
      g.fill(new Path2D(`M${ux} ${uy + th * 0.6}C${ux + uw * 0.3} ${uy - th * 0.2} ${ux + uw * 0.7} ${uy - th * 0.4} ${ux + uw * 1.02} ${uy - th * 0.9}C${ux + uw * 0.75} ${uy + th * 0.9} ${ux + uw * 0.35} ${uy + th * 1.1} ${ux} ${uy + th * 0.6}Z`));
    } else if (u.kind === 'tread') { // a bar cut by slanted grooves
      bar(role, ux, uy, uw, th);
      for (let k = 0, n = Math.round(uw / th / 1.1); k < n; k++) bar('cut', ux + (k + 0.5) * uw / n - th * 0.12, uy - 1, th * 0.24, th + 2, (k % 2 ? 1 : -1) * th * 0.3);
    } else if (u.kind === 'double') { bar(role, ux, uy, uw, th * 0.3); bar(role, ux, uy + th * 0.6, uw, th * 0.4); } else if (u.kind === 'wave') {
      paint(g, role, col); g.lineWidth = th * 0.55; g.lineCap = 'round'; g.beginPath();
      for (let k = 0, n = 48; k <= n; k++) { const a = ux + uw * k / n, b = uy + th / 2 + Math.sin(k / n * Math.PI * 2 * (u.n || 4)) * th * 0.3; if (k) g.lineTo(a, b); else g.moveTo(a, b); }
      g.stroke();
    } else bar(role, ux, uy, uw, th, slant * th / 2);
  }
  g.globalCompositeOperation = 'source-over';
}

/** Lines stacked: each line's scale, baseline and offset; the block's size in ems of the first line. */
function block(lines) {
  const ms = lines.map(measure), wide = Math.max(...ms.map((m, i) => (lines[i].fit ? 0 : m.w * (lines[i].size || 1)))) || ms[0].w;
  let y = 0;
  const rows = ms.map((m, i) => {
    const k = lines[i].fit ? wide / m.w * (lines[i].fit === true ? 1 : lines[i].fit) : lines[i].size || 1;
    if (i) y += (lines[i].lead ?? 0.2) * (lines[i].fit ? 1 : Math.max(k, 0.5));
    y += m.asc * k;
    const row = { L: lines[i], m, k, y };
    y += Math.max(m.desc, 0) * k;
    return row;
  });
  return { rows, w: Math.max(...rows.map((r) => r.m.w * r.k)), h: y };
}
function drawBlock(g, B, x, y, s, col, align = 'center') {
  for (const r of B.rows) drawLine(g, r.L, r.m, x + (align === 'left' ? 0 : (B.w - r.m.w * r.k) / 2 * s) + (r.L.dx || 0) * s, y + r.y * s, s * r.k, col);
}

/**
 * @param {CanvasRenderingContext2D} g @param {any} logo @param {number[]} box [x, y, w, h]
 * @param {{ ink: string, accent: string, field: string }} col
 * @param {{ mode?: string, tail?: string, dry?: boolean }} [o] dry: draw nothing
 * @returns {number | void} with dry, the height in pixels the main line's capitals would have
 */
export function drawLogo(g, logo, [x, y, w, h], col, { mode = 'h', tail = '', dry = false } = {}) {
  if (logo.grow && mode !== 'mark') { y -= h * (logo.grow - 1) / 2; h *= logo.grow; } // a script's loops may run into the sign's margin, so its small letters read as large as a sans's capitals
  const mark = mode === 'type' ? null : logo.mark, ar = mark?.ar || 1;
  const plan = (md) => {
    if (md === 'mark' || (mark?.named && md === 'v')) { const s = Math.min(w / ar, h); return { md: 'mark', s, score: s, mx: x + (w - s * ar) / 2, my: y + (h - s) / 2, ms: s }; }
    const B = block((md === 'v' && logo.stack) || logo.lines), T = tail ? block([{ t: tail.toUpperCase(), type: logo.tailType || 'avenirNextMedium', track: 0.16, size: 0.46 }]) : null;
    const main = B.rows[0].m.cap * B.rows[0].k;
    if (md === 'v') {
      const mh = mark ? (logo.markV ?? 1.5) * Math.max(main, B.h * 0.45, B.w * 0.13) : 0, gap = mark ? Math.max((logo.gapV ?? 0.28) * main, mh * 0.16) : 0; // a long word gets a mark it can carry
      const s = Math.min(w / Math.max(B.w, mh * ar), h / (mh + gap + B.h));
      return { md, B, s, score: s * main, mx: x + (w - mh * ar * s) / 2, my: y + (h - (mh + gap + B.h) * s) / 2, ms: mh * s, bx: x + (w - B.w * s) / 2, by: y + (h - (mh + gap + B.h) * s) / 2 + (mh + gap) * s };
    }
    const mh = mark ? (logo.markScale ?? 1.6) * (B.rows.length > 1 ? B.h / 1.25 : main) : 0, gap = mark ? (logo.gap ?? 0.32) * main : 0;
    const tw = T ? T.w + main * 1.1 : 0, tot = mh * ar + gap + B.w + tw, th = Math.max(mh, B.h);
    const s = Math.min(w / tot, h / th), ox = x + (w - tot * s) / 2, cy = y + h / 2;
    return { md, B, T, s, score: s * main, mx: ox, my: cy - mh * s / 2, ms: mh * s, bx: ox + (mh * ar + gap) * s, by: cy - B.h * s / 2, tx: ox + (mh * ar + gap + B.w) * s, main };
  };
  const p = mode === 'auto' ? (mark?.named && w / h < ar * 1.8 ? plan('mark') : [plan('h'), plan('v')].sort((a, b) => b.score - a.score)[0]) : plan(mode === 'type' ? 'h' : mode);
  if (dry) return p.score;
  if (mark && p.ms) drawLayers(g, mark, p.mx, p.my, p.ms, col);
  if (p.B) drawBlock(g, p.B, p.bx, p.by, p.s, col, p.md === 'h' && logo.align === 'left' ? 'left' : 'center');
  if (p.T) {
    const cy = y + h / 2, m = p.main * p.s;
    paint(g, 'accent', col); g.fillRect(p.tx + m * 0.5, cy - m * 0.7, Math.max(1, m * 0.05), m * 1.4);
    drawBlock(g, p.T, p.tx + m * 1.1, cy - p.T.h * p.s / 2, p.s, col);
  }
}
