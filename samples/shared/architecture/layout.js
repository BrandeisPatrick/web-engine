// Share plan selection with the game, the streamed tiles and the asset inspector.
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
export function hash(a, b) {
  let n = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function floors(m) {
  return [3, 4, 5].includes(m.form) || (m.form === 6 && m.w >= 11) ? 2 : 1;
}
