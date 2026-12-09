// Marks: the small set of generic shapes every invented company's, campus's and place's mark is built from, drawn on a
// 2D canvas. The van liveries (Liveries.js) draw them at load time; tools/sign-atlas.mjs draws a city's signs with them
// at build time from samples/<city>-drive/names.json, where a mark is one shape or two (a badge and the symbol knocked
// out of it in the sign's other colour). Plain geometry only: no letters, no real mark's outline.
//
//   MARKS                                         the shape names
//   drawMark(g, name, x, y, r, dir, colour, cut)  one shape of radius r centred at (x, y) in a y-up space (a y-down
//                                                 canvas: scale(1, -1) first); dir +1 / -1 mirrors it in x (arrows
//                                                 point forward); cut: the colour of its cut-outs (a leaf's vein, a
//                                                 house's door, a capsule's half, a gear's hub, a flame's core)

/** The shapes: badges first (filled outlines a symbol sits in), then symbols. */
export const MARKS = ['disc', 'square', 'diamond', 'hexagon', 'shield', 'arch',
  'arrow', 'chevron', 'leaf', 'bolt', 'drop', 'wave', 'key', 'ring', 'sun', 'bubble', 'house',
  'star', 'bars', 'triangle', 'flame', 'cup', 'capsule', 'gear', 'dot'];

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
  const round = (n, r0, r1, a0) => Array.from({ length: n }, (_, k) => { const a = a0 + k * Math.PI * 2 / n, q = k % 2 ? r1 : r0; return [Math.cos(a) * q, Math.sin(a) * q]; });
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
  } else if (name === 'disc') disc(0, 0, 0.95);
  else if (name === 'square') poly([[-0.84, -0.84], [0.84, -0.84], [0.84, 0.84], [-0.84, 0.84]]);
  else if (name === 'diamond') poly([[0, 0.98], [0.98, 0], [0, -0.98], [-0.98, 0]]);
  else if (name === 'hexagon') poly(round(6, 0.96, 0.96, Math.PI / 2));
  else if (name === 'shield') {
    g.beginPath(); g.moveTo(-0.82, 0.9); g.lineTo(0.82, 0.9); g.lineTo(0.82, 0.05);
    g.quadraticCurveTo(0.78, -0.62, 0, -0.98); g.quadraticCurveTo(-0.78, -0.62, -0.82, 0.05); g.closePath(); g.fill();
  } else if (name === 'arch') { g.beginPath(); g.moveTo(0.8, -0.92); g.lineTo(0.8, 0.12); g.arc(0, 0.12, 0.8, 0, Math.PI); g.lineTo(-0.8, -0.92); g.closePath(); g.fill(); }
  else if (name === 'star') poly(round(10, 0.96, 0.42, Math.PI / 2));
  else if (name === 'bars') for (const [a, h] of [[-0.72, 0.85], [-0.17, 1.3], [0.38, 1.75]]) g.fillRect(a, -0.85, 0.36, h);
  else if (name === 'triangle') poly([[0, 0.92], [0.9, -0.72], [-0.9, -0.72]]);
  else if (name === 'flame') {
    g.beginPath(); g.moveTo(0.08, 1); g.bezierCurveTo(0.95, 0.3, 0.85, -0.35, 0.55, -0.65); g.bezierCurveTo(0.25, -1, -0.3, -1, -0.58, -0.62);
    g.bezierCurveTo(-0.85, -0.25, -0.62, 0.2, -0.38, 0.38); g.bezierCurveTo(-0.32, 0.08, -0.12, -0.02, 0, 0.05); g.bezierCurveTo(0.22, 0.3, 0.3, 0.62, 0.08, 1); g.fill();
    g.fillStyle = cut; g.beginPath(); g.moveTo(0.02, 0.1); g.bezierCurveTo(0.42, -0.2, 0.35, -0.6, 0, -0.68); g.bezierCurveTo(-0.35, -0.6, -0.38, -0.25, 0.02, 0.1); g.fill();
  } else if (name === 'cup') {
    g.beginPath(); g.moveTo(-0.62, 0.5); g.lineTo(0.42, 0.5); g.lineTo(0.36, -0.42); g.quadraticCurveTo(0.32, -0.66, 0.08, -0.66);
    g.lineTo(-0.32, -0.66); g.quadraticCurveTo(-0.56, -0.66, -0.58, -0.42); g.closePath(); g.fill();
    ring(0.5, 0.02, 0.22, 0.13); g.fillRect(-0.88, -0.9, 1.6, 0.14);
    g.lineWidth = 0.1; for (const a of [-0.32, 0.08]) { g.beginPath(); g.moveTo(a, 0.62); g.quadraticCurveTo(a + 0.14, 0.78, a, 0.95); g.stroke(); }
  } else if (name === 'capsule') {
    g.rotate(Math.PI / 4);
    const pill = (x0, x1, h) => { g.beginPath(); g.moveTo(x0, h); g.lineTo(x1, h); g.arc(x1, 0, h, Math.PI / 2, -Math.PI / 2, true); g.lineTo(x0, -h); g.arc(x0, 0, h, -Math.PI / 2, Math.PI / 2, true); g.fill(); };
    pill(-0.6, 0.6, 0.4);
    g.fillStyle = cut; g.beginPath(); g.moveTo(0.04, 0.29); g.lineTo(0.6, 0.29); g.arc(0.6, 0, 0.29, Math.PI / 2, -Math.PI / 2, true); g.lineTo(0.04, -0.29); g.closePath(); g.fill();
  } else if (name === 'gear') { poly(round(16, 0.96, 0.74, Math.PI / 16)); g.fillStyle = cut; disc(0, 0, 0.32); }
  else if (name === 'dot') disc(0, 0, 0.42);
  g.restore();
}
