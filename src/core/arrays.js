/**
 * Hand an exclusively owned typed array back before the next collection.
 * Every view of its buffer becomes empty. Without transfer, leave it to GC.
 */
export function releaseArray(a) {
  const b = a && a.buffer;
  if (b && b.transfer && !b.detached) b.transfer(0);
}

/**
 * The buffers of the typed arrays in a message, each once: what postMessage can hand over in place of copying it. Looked
 * for in its objects, not in its lists (those hold points and the like: many, and no arrays in them).
 * @param {object} message @returns {ArrayBuffer[]}
 */
export function buffersOf(message, own = new Set()) {
  for (const v of Object.values(message)) {
    if (ArrayBuffer.isView(v)) own.add(v.buffer);
    else if (v && typeof v === 'object' && !Array.isArray(v)) buffersOf(v, own);
  }
  return [...own];
}

/**
 * The box and the sphere round points (x, y, z in a row), as BufferGeometry.computeBoundingBox and computeBoundingSphere
 * work them out: [x0, y0, z0, x1, y1, z1, radius] (the sphere's centre is the box's), or null: none, or not a number.
 */
export function pointBounds(a) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, bad = !a.length;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    if (x !== x || y !== y || z !== z) bad = true;
  }
  if (bad) return null;
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  let r2 = 0;
  for (let i = 0; i < a.length; i += 3) { const dx = cx - a[i], dy = cy - a[i + 1], dz = cz - a[i + 2], d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
  return [x0, y0, z0, x1, y1, z1, Math.sqrt(r2)];
}
