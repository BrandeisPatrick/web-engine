// Marks: the eleven plain shapes of the van liveries (Liveries.js draws them at load time), on a 2D canvas. A city's
// sign atlas draws a livery brand's sign with the same shape (tools/logo-draw.mjs), so the sign matches the van; every
// other brand and place has a logo of its own (samples/<city>-drive/logos.js). Plain geometry only: no letters, no
// real mark's outline.
//
//   MARKS                                         the shape names
//   drawMark(g, name, x, y, r, dir, colour, cut)  one shape of radius r centred at (x, y) in a y-up space (a y-down
//                                                 canvas: scale(1, -1) first); dir +1 / -1 mirrors it in x (arrows
//                                                 point forward); cut: the colour of its cut-outs (a leaf's vein, a
//                                                 house's door)
//   circ, ring, poly, star, rrect, arcBand        SVG path strings (a 100 x 100 box, y down) for the logo recipes of
//                                                 samples/<city>-drive/logos.js (tools/logo-draw.mjs draws them)

export const MARKS = ['arrow', 'chevron', 'leaf', 'bolt', 'drop', 'wave', 'key', 'ring', 'sun', 'bubble', 'house'];

/**
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} g
 * @param {string} name @param {number} x @param {number} y @param {number} r @param {number} dir
 * @param {string} c @param {string} cut
 */
export function drawMark(g, name, x, y, r, dir, c, cut) {
  g.save();
  g.translate(x, y); g.scale(r * dir, r);
  g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
  const poly = (pts) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
  const disc = (a, b, rr) => { g.beginPath(); g.arc(a, b, rr, 0, Math.PI * 2); g.fill(); };
  const ring = (a, b, rr, lw) => { g.lineWidth = lw; g.beginPath(); g.arc(a, b, rr, 0, Math.PI * 2); g.stroke(); };
  if (name === 'arrow') poly([[-0.85, -0.2], [0.15, -0.2], [0.15, -0.6], [0.9, 0], [0.15, 0.6], [0.15, 0.2], [-0.85, 0.2]]);
  else if (name === 'chevron') for (const o of [-0.55, 0.15]) poly([[o - 0.3, -0.75], [o, -0.75], [o + 0.45, 0], [o, 0.75], [o - 0.3, 0.75], [o + 0.15, 0]]);
  else if (name === 'leaf') {
    g.beginPath(); g.moveTo(-0.75, -0.75); g.quadraticCurveTo(-0.85, 0.7, 0.8, 0.8); g.quadraticCurveTo(0.7, -0.85, -0.75, -0.75); g.fill();
    g.strokeStyle = cut; g.lineWidth = 0.09;
    g.beginPath(); g.moveTo(-0.6, -0.6); g.lineTo(0.55, 0.55); g.stroke();
  } else if (name === 'bolt') poly([[0.25, 1], [-0.55, -0.12], [-0.05, -0.12], [-0.3, -1], [0.6, 0.2], [0.08, 0.2], [0.35, 1]]);
  else if (name === 'drop') { disc(0, -0.32, 0.6); poly([[-0.56, -0.12], [0.56, -0.12], [0, 0.98]]); }
  else if (name === 'wave') { g.lineWidth = 0.17; for (const o of [-0.45, 0, 0.45]) { g.beginPath(); for (let k = 0; k <= 24; k++) { const a = -0.85 + 1.7 * k / 24, b = o + 0.16 * Math.sin(a * Math.PI * 1.6); if (k) g.lineTo(a, b); else g.moveTo(a, b); } g.stroke(); } }
  else if (name === 'key') { ring(-0.48, 0, 0.32, 0.17); g.fillRect(-0.16, -0.085, 1.06, 0.17); g.fillRect(0.5, -0.4, 0.14, 0.33); g.fillRect(0.74, -0.32, 0.14, 0.25); }
  else if (name === 'ring') { ring(0, 0, 0.68, 0.26); disc(0, 0, 0.2); }
  else if (name === 'sun') { disc(0, 0, 0.44); g.lineWidth = 0.13; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62); g.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.92); g.stroke(); } }
  else if (name === 'bubble') { ring(-0.25, -0.2, 0.5, 0.13); ring(0.5, 0.35, 0.3, 0.11); ring(0.15, 0.78, 0.15, 0.09); }
  else if (name === 'house') {
    poly([[-0.75, -0.85], [-0.75, 0.15], [0, 0.85], [0.75, 0.15], [0.75, -0.85]]);
    g.fillStyle = cut; g.fillRect(-0.18, -0.85, 0.36, 0.6);
  }
  g.restore();
}

// ------------------------------------------------------------------ path helpers (the logo recipes)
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
