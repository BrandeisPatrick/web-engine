// What the canvas signs painted at load share (Roadside's freeway signs, Edges' closure plates, Furniture's sign atlas;
// the van liveries' canvas): the font, a canvas wherever one can be made, text shrunk to a width.
//   SIGN_FONT        the signs' font family
//   newCanvas(w, h)  the page's canvas (makeCanvas), an OffscreenCanvas without a DOM, or null without either
//   shrinkText(ctx, text, x, y, maxW, size, weight = 'bold')  text at x, y, its font stepped down 2 px at a time from
//                    `size` until it is no wider than maxW (to about 10 px); Furniture's fitText squeezes it instead
import { makeCanvas } from '../render/TextureSets.js';
export const SIGN_FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

export function newCanvas(w, h) {
  if (typeof document !== 'undefined') return makeCanvas(w, h);
  return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : null;
}

export function shrinkText(ctx, text, x, y, maxW, size, weight = 'bold') {
  let s = size; do { ctx.font = `${weight} ${s}px ${SIGN_FONT}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 8);
  ctx.fillText(text, x, y);
}
